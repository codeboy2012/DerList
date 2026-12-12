/**
 * Owner alerts for shared Crawl4AI usage.
 *
 * The shared counter is capped at 50,000 requests a day. Crossing 80% or 100%
 * means one account may be using more than its fair share, so the owner gets
 * an in-app notification and, when SMTP is configured, an email. Both lists
 * name the top accounts for the day.
 *
 * Each threshold is recorded once per UTC day in `crawl_usage_alerts`. The
 * route checks on every crawl while usage is at or above a threshold, so a
 * restart or a failed delivery retries on a later request instead of losing
 * the day's warning. The worker deletes rows older than 30 days.
 */

import { Role } from '@prisma/client';
import { CRAWL_INSTANCE_DAILY_LIMIT, utcDayStart } from '@/lib/api/crawl-quota';
import { isEmailConfigured, sendCrawlUsageAlertEmail } from '@/lib/email';
import { prisma } from '@/lib/prisma';

export const CRAWL_80_PERCENT_USAGE = Math.ceil(CRAWL_INSTANCE_DAILY_LIMIT * 0.8);
export type CrawlUsageAlertThreshold = 80 | 100;

export interface TopCrawlConsumer {
  username: string;
  email: string;
  count: number;
}

const TOP_CONSUMER_COUNT = 5;
const RETRY_UNSENT_AFTER_MS = 10 * 60 * 1000;
const RECHECK_BUSY_AFTER_MS = 60 * 1000;

/** How many days of alert history the worker keeps. */
const CRAWL_USAGE_ALERT_RETENTION_DAYS = 30;

/** Thresholds this process has already handled. */
const deliveredInThisProcess = new Set<string>();
/** Last check for a threshold that another request was still delivering. */
const checkedRecently = new Map<string, number>();

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/** Every threshold that this usage has reached, in ascending order. */
export function crawlAlertThresholds(instanceUsed: number): CrawlUsageAlertThreshold[] {
  const reached: CrawlUsageAlertThreshold[] = [];
  if (instanceUsed >= CRAWL_80_PERCENT_USAGE) reached.push(80);
  if (instanceUsed >= CRAWL_INSTANCE_DAILY_LIMIT) reached.push(100);
  return reached;
}

/**
 * Delete alert rows older than the retention window.
 *
 * The worker calls this on its schedule. Old rows are never retried because
 * delivery only looks at the current UTC day.
 */
export async function cleanupOldCrawlUsageAlerts(now: Date = new Date()): Promise<number> {
  const cutoff = utcDayStart(now);
  cutoff.setUTCDate(cutoff.getUTCDate() - CRAWL_USAGE_ALERT_RETENTION_DAYS);

  const result = await prisma.crawlUsageAlert.deleteMany({
    where: { day: { lt: cutoff } },
  });

  return result.count;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
  );
}

type AlertClaim = { state: 'claimed'; id: string } | { state: 'sent' } | { state: 'busy' };

async function claimAlert(day: Date, threshold: CrawlUsageAlertThreshold): Promise<AlertClaim> {
  try {
    const alert = await prisma.crawlUsageAlert.create({
      data: { day, threshold },
      select: { id: true },
    });
    return { state: 'claimed', id: alert.id };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;

    const existing = await prisma.crawlUsageAlert.findUnique({
      where: { day_threshold: { day, threshold } },
      select: { id: true, sentAt: true, createdAt: true },
    });
    if (!existing || existing.sentAt) return { state: 'sent' };
    if (Date.now() - existing.createdAt.getTime() < RETRY_UNSENT_AFTER_MS) {
      return { state: 'busy' };
    }

    // A previous attempt stopped before it could finish. Take over its row.
    await prisma.crawlUsageAlert.deleteMany({ where: { id: existing.id, sentAt: null } });
    try {
      const alert = await prisma.crawlUsageAlert.create({
        data: { day, threshold },
        select: { id: true },
      });
      return { state: 'claimed', id: alert.id };
    } catch (retryError) {
      if (isUniqueViolation(retryError)) return { state: 'busy' };
      throw retryError;
    }
  }
}

async function topCrawlConsumers(day: Date): Promise<TopCrawlConsumer[]> {
  const rows = await prisma.crawlUsage.findMany({
    where: { day },
    orderBy: { count: 'desc' },
    take: TOP_CONSUMER_COUNT,
    select: {
      count: true,
      user: { select: { username: true, email: true } },
    },
  });

  return rows.map((row) => ({
    username: row.user.username,
    email: row.user.email,
    count: row.count,
  }));
}

function usageSummary(
  threshold: CrawlUsageAlertThreshold,
  used: number,
  consumers: TopCrawlConsumer[]
): string {
  const percent = Math.min(100, Math.floor((used / CRAWL_INSTANCE_DAILY_LIMIT) * 100));
  const remaining = Math.max(0, CRAWL_INSTANCE_DAILY_LIMIT - used);
  const headline =
    threshold === 100
      ? `The shared crawler used all ${formatCount(CRAWL_INSTANCE_DAILY_LIMIT)} daily requests. New crawls are blocked until 00:00 UTC.`
      : `The shared crawler used ${formatCount(used)} of ${formatCount(CRAWL_INSTANCE_DAILY_LIMIT)} requests (${percent}%). ${formatCount(remaining)} remain until 00:00 UTC.`;
  const accounts =
    consumers.length > 0
      ? `Top accounts today: ${consumers
          .map(
            (consumer) => `@${consumer.username} (${consumer.email}) ${formatCount(consumer.count)}`
          )
          .join('; ')}.`
      : 'No account usage was recorded.';

  return `${headline} ${accounts}`;
}

async function markSent(alertId: string): Promise<void> {
  await prisma.crawlUsageAlert.update({
    where: { id: alertId },
    data: { sentAt: new Date() },
  });
}

async function deliverAlert(
  alertId: string,
  threshold: CrawlUsageAlertThreshold,
  used: number,
  resetAt: Date
): Promise<void> {
  const owners = await prisma.user.findMany({
    where: { role: Role.OWNER, disabled: false },
    select: { id: true, email: true },
  });

  if (owners.length === 0) {
    console.warn('[crawl-alerts] Usage threshold reached but no active owner exists.');
    await markSent(alertId);
    return;
  }

  // resetAt is the next UTC midnight, so one millisecond before it is today.
  const day = utcDayStart(new Date(resetAt.getTime() - 1));
  let consumers: TopCrawlConsumer[] = [];
  try {
    consumers = await topCrawlConsumers(day);
  } catch (error) {
    console.error('[crawl-alerts] Could not read the top accounts:', error);
  }

  const title =
    threshold === 100
      ? 'Crawl4AI shared daily cap reached'
      : 'Crawl4AI usage reached 80% of the daily cap';

  await prisma.notification.createMany({
    data: owners.map((owner) => ({
      userId: owner.id,
      type: 'SYSTEM' as const,
      title,
      body: usageSummary(threshold, used, consumers),
      href: '/admin',
    })),
  });

  if (!isEmailConfigured()) {
    console.warn(`[crawl-alerts] ${title}: ${usageSummary(threshold, used, consumers)}`);
  } else {
    await Promise.all(
      owners.map((owner) =>
        sendCrawlUsageAlertEmail(owner.email, {
          threshold,
          used,
          limit: CRAWL_INSTANCE_DAILY_LIMIT,
          consumers,
          resetAt,
        }).catch((error) => {
          console.error('[crawl-alerts] Owner email failed:', error);
        })
      )
    );
  }

  await markSent(alertId);
}

/**
 * Deliver every reached threshold that this day has not delivered yet.
 *
 * A claim row makes delivery idempotent across restarts and app processes. A
 * delivery that throws releases the row so the next crawl can retry it.
 */
export async function notifyCrawlUsageThresholds(
  thresholds: CrawlUsageAlertThreshold[],
  used: number,
  resetAt: Date
): Promise<void> {
  const day = utcDayStart(new Date(resetAt.getTime() - 1));

  for (const threshold of thresholds) {
    const key = `${day.toISOString()}:${threshold}`;
    if (deliveredInThisProcess.has(key)) continue;

    const lastCheck = checkedRecently.get(key);
    if (lastCheck != null && Date.now() - lastCheck < RECHECK_BUSY_AFTER_MS) continue;
    checkedRecently.set(key, Date.now());

    try {
      const claim = await claimAlert(day, threshold);
      if (claim.state === 'sent') {
        deliveredInThisProcess.add(key);
        continue;
      }
      if (claim.state === 'busy') continue;

      try {
        await deliverAlert(claim.id, threshold, used, resetAt);
        deliveredInThisProcess.add(key);
      } catch (error) {
        console.error('[crawl-alerts] Could not deliver the alert:', error);
        await prisma.crawlUsageAlert
          .deleteMany({ where: { id: claim.id, sentAt: null } })
          .catch((deleteError) => {
            console.error('[crawl-alerts] Could not release the alert for retry:', deleteError);
          });
      }
    } catch (error) {
      console.error('[crawl-alerts] Could not claim the alert:', error);
    }
  }
}
