import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  consumeCrawlQuota,
  CRAWL_DAILY_LIMIT,
  getCrawlQuota,
  utcDayEnd,
  utcDayStart,
} from '@/lib/api/crawl-quota';

const { findUnique, queryRaw } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    crawlUsage: { findUnique },
    $queryRaw: queryRaw,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Crawl4AI daily quota', () => {
  it('uses UTC midnight boundaries', () => {
    const now = new Date('2026-12-11T23:59:59.000Z');

    expect(utcDayStart(now).toISOString()).toBe('2026-12-11T00:00:00.000Z');
    expect(utcDayEnd(now).toISOString()).toBe('2026-12-12T00:00:00.000Z');
  });

  it('reports no usage when the account has no row today', async () => {
    findUnique.mockResolvedValue(null);

    const quota = await getCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota).toMatchObject({
      limit: CRAWL_DAILY_LIMIT,
      used: 0,
      remaining: CRAWL_DAILY_LIMIT,
    });
    expect(quota.resetAt.toISOString()).toBe('2026-12-12T00:00:00.000Z');
  });

  it('clamps a stored count to the daily limit', async () => {
    findUnique.mockResolvedValue({ count: CRAWL_DAILY_LIMIT + 10 });

    const quota = await getCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota.used).toBe(CRAWL_DAILY_LIMIT);
    expect(quota.remaining).toBe(0);
  });

  it('allows a request below the limit and returns the new count', async () => {
    queryRaw.mockResolvedValue([{ count: 42 }]);

    const quota = await consumeCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota.allowed).toBe(true);
    expect(quota.used).toBe(42);
    expect(quota.remaining).toBe(CRAWL_DAILY_LIMIT - 42);
  });

  it('refuses a request when the atomic update returns no row', async () => {
    queryRaw.mockResolvedValue([]);

    const quota = await consumeCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota.allowed).toBe(false);
    expect(quota.used).toBe(CRAWL_DAILY_LIMIT);
    expect(quota.remaining).toBe(0);
  });
});
