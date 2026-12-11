/**
 * Daily Crawl4AI API quota.
 *
 * Every account gets 5,000 crawler requests per UTC day. The shared crawler
 * also has a 50,000-request daily safety cap across all accounts, so creating
 * more accounts cannot make the total unlimited.
 *
 * Both counters live in PostgreSQL so they survive restarts and are shared by
 * every app process.
 */

import { prisma } from '@/lib/prisma';

export const CRAWL_DAILY_LIMIT = 5_000;
export const CRAWL_INSTANCE_DAILY_LIMIT = 50_000;

// Serializes the two counter updates. The lock is released at commit.
const CRAWL_QUOTA_LOCK_KEY = 20_261_211;

export interface CrawlQuota {
  limit: number;
  used: number;
  remaining: number;
  resetAt: Date;
  instanceLimit: number;
  instanceUsed: number;
  instanceRemaining: number;
}

export interface CrawlQuotaDecision extends CrawlQuota {
  allowed: boolean;
  blockedBy: 'account' | 'instance' | null;
}

/** Midnight UTC at the start of the day that contains `now`. */
export function utcDayStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Midnight UTC at the start of the next day. */
export function utcDayEnd(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

function quotaFromCounts(accountCount: number, instanceCount: number, resetAt: Date): CrawlQuota {
  const used = Math.min(Math.max(0, accountCount), CRAWL_DAILY_LIMIT);
  const instanceUsed = Math.min(Math.max(0, instanceCount), CRAWL_INSTANCE_DAILY_LIMIT);

  return {
    limit: CRAWL_DAILY_LIMIT,
    used,
    remaining: Math.max(0, CRAWL_DAILY_LIMIT - used),
    resetAt,
    instanceLimit: CRAWL_INSTANCE_DAILY_LIMIT,
    instanceUsed,
    instanceRemaining: Math.max(0, CRAWL_INSTANCE_DAILY_LIMIT - instanceUsed),
  };
}

/** Read today's account and shared usage without consuming a request. */
export async function getCrawlQuota(userId: string, now: Date = new Date()): Promise<CrawlQuota> {
  const day = utcDayStart(now);
  const [account, instance] = await Promise.all([
    prisma.crawlUsage.findUnique({
      where: { userId_day: { userId, day } },
      select: { count: true },
    }),
    prisma.crawlGlobalUsage.findUnique({
      where: { day },
      select: { count: true },
    }),
  ]);

  return quotaFromCounts(account?.count ?? 0, instance?.count ?? 0, utcDayEnd(now));
}

/**
 * Consume one request.
 *
 * A transaction-scoped lock serializes the account and shared counters. The
 * request is accepted only when both counters are below their caps, so the
 * shared cap cannot be exceeded by concurrent requests or multiple processes.
 */
export async function consumeCrawlQuota(
  userId: string,
  now: Date = new Date()
): Promise<CrawlQuotaDecision> {
  const day = utcDayStart(now);
  const resetAt = utcDayEnd(now);

  return prisma.$transaction(async (tx) => {
    // The function returns void, which $queryRaw cannot deserialize. Execute
    // it without reading a result so the transaction-scoped lock is held.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CRAWL_QUOTA_LOCK_KEY})`;

    const account = await tx.crawlUsage.findUnique({
      where: { userId_day: { userId, day } },
      select: { count: true },
    });
    const instance = await tx.crawlGlobalUsage.findUnique({
      where: { day },
      select: { count: true },
    });

    const accountCount = account?.count ?? 0;
    const instanceCount = instance?.count ?? 0;

    if (accountCount >= CRAWL_DAILY_LIMIT) {
      return {
        ...quotaFromCounts(accountCount, instanceCount, resetAt),
        allowed: false,
        blockedBy: 'account' as const,
      };
    }

    if (instanceCount >= CRAWL_INSTANCE_DAILY_LIMIT) {
      return {
        ...quotaFromCounts(accountCount, instanceCount, resetAt),
        allowed: false,
        blockedBy: 'instance' as const,
      };
    }

    await tx.crawlUsage.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, count: 1 },
      update: { count: { increment: 1 } },
    });
    await tx.crawlGlobalUsage.upsert({
      where: { day },
      create: { day, count: 1 },
      update: { count: { increment: 1 } },
    });

    return {
      ...quotaFromCounts(accountCount + 1, instanceCount + 1, resetAt),
      allowed: true,
      blockedBy: null,
    };
  });
}
