import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consumeCrawlQuota, CRAWL_INSTANCE_DAILY_LIMIT, utcDayStart } from '@/lib/api/crawl-quota';

const hasDatabase = Boolean(process.env.DATABASE_URL);
const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const now = new Date('2099-12-31T12:00:00.000Z');
const day = utcDayStart(now);
const email = `crawl-quota-${suffix}@example.test`;

describe.skipIf(!hasDatabase)('Crawl4AI shared quota in PostgreSQL', () => {
  let prisma: typeof import('@/lib/prisma').prisma;
  let userId: string;

  beforeAll(async () => {
    ({ prisma } = await import('@/lib/prisma'));
    const user = await prisma.user.create({
      data: {
        email,
        username: `crawl-quota-${suffix}`,
        displayName: 'Crawl Quota Test',
        passwordHash: 'not-a-real-hash',
      },
      select: { id: true },
    });
    userId = user.id;
    await prisma.crawlGlobalUsage.deleteMany({ where: { day } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { email } });
    await prisma.crawlGlobalUsage.deleteMany({ where: { day } });
    await prisma.$disconnect();
  });

  it('serializes concurrent requests at the shared boundary', async () => {
    await prisma.crawlGlobalUsage.create({
      data: { day, count: CRAWL_INSTANCE_DAILY_LIMIT - 1 },
    });

    const results = await Promise.all([
      consumeCrawlQuota(userId, now),
      consumeCrawlQuota(userId, now),
    ]);

    expect(results.filter((result) => result.allowed)).toHaveLength(1);
    expect(results.filter((result) => result.blockedBy === 'instance')).toHaveLength(1);

    const [global, account] = await Promise.all([
      prisma.crawlGlobalUsage.findUnique({ where: { day }, select: { count: true } }),
      prisma.crawlUsage.findUnique({
        where: { userId_day: { userId, day } },
        select: { count: true },
      }),
    ]);

    expect(global?.count).toBe(CRAWL_INSTANCE_DAILY_LIMIT);
    expect(account?.count).toBe(1);
  });
});
