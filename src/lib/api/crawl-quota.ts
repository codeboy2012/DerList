/**
 * Daily Crawl4AI API quota.
 *
 * Every account gets 5,000 crawler requests per UTC day. The counter lives in
 * PostgreSQL so it survives restarts and is shared by every app process.
 */

import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';

export const CRAWL_DAILY_LIMIT = 5_000;

export interface CrawlQuota {
  limit: number;
  used: number;
  remaining: number;
  resetAt: Date;
}

export interface CrawlQuotaDecision extends CrawlQuota {
  allowed: boolean;
}

/** Midnight UTC at the start of the day that contains `now`. */
export function utcDayStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Midnight UTC at the start of the next day. */
export function utcDayEnd(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

function quotaFromCount(count: number, resetAt: Date): CrawlQuota {
  const used = Math.min(Math.max(0, count), CRAWL_DAILY_LIMIT);
  return {
    limit: CRAWL_DAILY_LIMIT,
    used,
    remaining: Math.max(0, CRAWL_DAILY_LIMIT - used),
    resetAt,
  };
}

/** Read today's usage without consuming a request. */
export async function getCrawlQuota(userId: string, now: Date = new Date()): Promise<CrawlQuota> {
  const row = await prisma.crawlUsage.findUnique({
    where: { userId_day: { userId, day: utcDayStart(now) } },
    select: { count: true },
  });

  return quotaFromCount(row?.count ?? 0, utcDayEnd(now));
}

/**
 * Consume one request. The insert-or-increment is atomic, so two concurrent
 * requests cannot both take the last slot.
 */
export async function consumeCrawlQuota(
  userId: string,
  now: Date = new Date()
): Promise<CrawlQuotaDecision> {
  const day = utcDayStart(now);
  const resetAt = utcDayEnd(now);

  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "crawl_usage" ("id", "userId", "day", "count", "updatedAt")
    VALUES (${randomUUID()}, ${userId}, ${day}, 1, NOW())
    ON CONFLICT ("userId", "day")
    DO UPDATE SET "count" = "crawl_usage"."count" + 1, "updatedAt" = NOW()
    WHERE "crawl_usage"."count" < ${CRAWL_DAILY_LIMIT}
    RETURNING "count"
  `;

  if (rows.length === 0) {
    return { ...quotaFromCount(CRAWL_DAILY_LIMIT, resetAt), allowed: false };
  }

  return { ...quotaFromCount(Number(rows[0].count), resetAt), allowed: true };
}
