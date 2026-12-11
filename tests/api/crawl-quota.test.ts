import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  consumeCrawlQuota,
  CRAWL_DAILY_LIMIT,
  CRAWL_INSTANCE_DAILY_LIMIT,
  getCrawlQuota,
  utcDayEnd,
  utcDayStart,
} from '@/lib/api/crawl-quota';

const { findUnique, globalFindUnique, accountUpsert, globalUpsert, lock, transaction } = vi.hoisted(
  () => ({
    findUnique: vi.fn(),
    globalFindUnique: vi.fn(),
    accountUpsert: vi.fn(),
    globalUpsert: vi.fn(),
    lock: vi.fn(),
    transaction: vi.fn(),
  })
);

const tx = {
  $queryRaw: lock,
  crawlUsage: { findUnique, upsert: accountUpsert },
  crawlGlobalUsage: { findUnique: globalFindUnique, upsert: globalUpsert },
};

vi.mock('@/lib/prisma', () => ({
  prisma: {
    crawlUsage: { findUnique },
    crawlGlobalUsage: { findUnique: globalFindUnique },
    $transaction: transaction,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  transaction.mockImplementation((callback: (client: typeof tx) => Promise<unknown>) =>
    callback(tx)
  );
  lock.mockResolvedValue([{ lock: null }]);
  accountUpsert.mockResolvedValue({});
  globalUpsert.mockResolvedValue({});
});

describe('Crawl4AI daily quota', () => {
  it('uses UTC midnight boundaries', () => {
    const now = new Date('2026-12-11T23:59:59.000Z');

    expect(utcDayStart(now).toISOString()).toBe('2026-12-11T00:00:00.000Z');
    expect(utcDayEnd(now).toISOString()).toBe('2026-12-12T00:00:00.000Z');
  });

  it('reports no usage when neither counter has a row today', async () => {
    findUnique.mockResolvedValue(null);
    globalFindUnique.mockResolvedValue(null);

    const quota = await getCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota).toMatchObject({
      limit: CRAWL_DAILY_LIMIT,
      used: 0,
      remaining: CRAWL_DAILY_LIMIT,
      instanceLimit: CRAWL_INSTANCE_DAILY_LIMIT,
      instanceUsed: 0,
      instanceRemaining: CRAWL_INSTANCE_DAILY_LIMIT,
    });
    expect(quota.resetAt.toISOString()).toBe('2026-12-12T00:00:00.000Z');
  });

  it('clamps stored account and shared counts to their caps', async () => {
    findUnique.mockResolvedValue({ count: CRAWL_DAILY_LIMIT + 10 });
    globalFindUnique.mockResolvedValue({ count: CRAWL_INSTANCE_DAILY_LIMIT + 10 });

    const quota = await getCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota.used).toBe(CRAWL_DAILY_LIMIT);
    expect(quota.remaining).toBe(0);
    expect(quota.instanceUsed).toBe(CRAWL_INSTANCE_DAILY_LIMIT);
    expect(quota.instanceRemaining).toBe(0);
  });

  it('allows a request below both caps and increments both counters', async () => {
    findUnique.mockResolvedValue({ count: 41 });
    globalFindUnique.mockResolvedValue({ count: 100 });

    const quota = await consumeCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota.allowed).toBe(true);
    expect(quota.blockedBy).toBeNull();
    expect(quota.used).toBe(42);
    expect(quota.remaining).toBe(CRAWL_DAILY_LIMIT - 42);
    expect(quota.instanceUsed).toBe(101);
    expect(quota.instanceRemaining).toBe(CRAWL_INSTANCE_DAILY_LIMIT - 101);
    expect(accountUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { count: { increment: 1 } } })
    );
    expect(globalUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { count: { increment: 1 } } })
    );
    expect(lock).toHaveBeenCalledTimes(1);
  });

  it('refuses a request at the account cap without incrementing either counter', async () => {
    findUnique.mockResolvedValue({ count: CRAWL_DAILY_LIMIT });
    globalFindUnique.mockResolvedValue({ count: 100 });

    const quota = await consumeCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota.allowed).toBe(false);
    expect(quota.blockedBy).toBe('account');
    expect(quota.used).toBe(CRAWL_DAILY_LIMIT);
    expect(quota.remaining).toBe(0);
    expect(accountUpsert).not.toHaveBeenCalled();
    expect(globalUpsert).not.toHaveBeenCalled();
  });

  it('refuses a request at the shared cap without incrementing either counter', async () => {
    findUnique.mockResolvedValue({ count: 100 });
    globalFindUnique.mockResolvedValue({ count: CRAWL_INSTANCE_DAILY_LIMIT });

    const quota = await consumeCrawlQuota('user-1', new Date('2026-12-11T12:00:00.000Z'));

    expect(quota.allowed).toBe(false);
    expect(quota.blockedBy).toBe('instance');
    expect(quota.used).toBe(100);
    expect(quota.instanceUsed).toBe(CRAWL_INSTANCE_DAILY_LIMIT);
    expect(quota.instanceRemaining).toBe(0);
    expect(accountUpsert).not.toHaveBeenCalled();
    expect(globalUpsert).not.toHaveBeenCalled();
  });
});
