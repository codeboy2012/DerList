import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findOwners: vi.fn(),
  findUsage: vi.fn(),
  createNotifications: vi.fn(),
  createAlert: vi.fn(),
  findAlert: vi.fn(),
  updateAlert: vi.fn(),
  deleteAlerts: vi.fn(),
  isEmailConfigured: vi.fn(),
  sendAlertEmail: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findMany: mocks.findOwners },
    crawlUsage: { findMany: mocks.findUsage },
    notification: { createMany: mocks.createNotifications },
    crawlUsageAlert: {
      create: mocks.createAlert,
      findUnique: mocks.findAlert,
      update: mocks.updateAlert,
      deleteMany: mocks.deleteAlerts,
    },
  },
}));

vi.mock('@/lib/email', () => ({
  isEmailConfigured: mocks.isEmailConfigured,
  sendCrawlUsageAlertEmail: mocks.sendAlertEmail,
}));

const { cleanupOldCrawlUsageAlerts, crawlAlertThresholds, notifyCrawlUsageThresholds } =
  await import('@/lib/api/crawl-alerts');

function resetAt(day: number): Date {
  return new Date(Date.UTC(2026, 11, day));
}

function uniqueViolation(): Error & { code: string } {
  return Object.assign(new Error('duplicate alert'), { code: 'P2002' });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findOwners.mockResolvedValue([{ id: 'owner-1', email: 'owner@example.com' }]);
  mocks.findUsage.mockResolvedValue([
    { count: 9000, user: { username: 'heavy', email: 'heavy@example.com' } },
    { count: 4200, user: { username: 'light', email: 'light@example.com' } },
  ]);
  mocks.createNotifications.mockResolvedValue({ count: 1 });
  mocks.createAlert.mockResolvedValue({ id: 'alert-1' });
  mocks.findAlert.mockResolvedValue(null);
  mocks.updateAlert.mockResolvedValue({});
  mocks.deleteAlerts.mockResolvedValue({ count: 1 });
  mocks.isEmailConfigured.mockReturnValue(false);
  mocks.sendAlertEmail.mockResolvedValue(undefined);
});

describe('crawlAlertThresholds', () => {
  it('returns every reached threshold, not only an exact count', () => {
    expect(crawlAlertThresholds(39_999)).toEqual([]);
    expect(crawlAlertThresholds(40_000)).toEqual([80]);
    expect(crawlAlertThresholds(45_000)).toEqual([80]);
    expect(crawlAlertThresholds(49_999)).toEqual([80]);
    expect(crawlAlertThresholds(50_000)).toEqual([80, 100]);
  });
});

describe('cleanupOldCrawlUsageAlerts', () => {
  it('deletes rows older than the 30-day retention window', async () => {
    mocks.deleteAlerts.mockResolvedValue({ count: 3 });

    await expect(cleanupOldCrawlUsageAlerts(new Date('2026-12-12T23:59:59.000Z'))).resolves.toBe(3);

    expect(mocks.deleteAlerts).toHaveBeenCalledWith({
      where: { day: { lt: new Date('2026-11-12T00:00:00.000Z') } },
    });
  });

  it('reports zero when there is nothing to delete', async () => {
    mocks.deleteAlerts.mockResolvedValue({ count: 0 });

    await expect(cleanupOldCrawlUsageAlerts(new Date('2026-12-12T12:00:00.000Z'))).resolves.toBe(0);
  });
});

describe('notifyCrawlUsageThresholds', () => {
  it('writes one notice per threshold with the top accounts and emails the owner', async () => {
    mocks.isEmailConfigured.mockReturnValue(true);

    await notifyCrawlUsageThresholds([80], 40_000, resetAt(12));

    expect(mocks.createAlert).toHaveBeenCalledWith({
      data: { day: new Date('2026-12-11T00:00:00.000Z'), threshold: 80 },
      select: { id: true },
    });
    const data = mocks.createNotifications.mock.calls[0][0].data;
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      userId: 'owner-1',
      type: 'SYSTEM',
      title: 'Crawl4AI usage reached 80% of the daily cap',
      href: '/admin',
    });
    expect(data[0].body).toContain('40,000 of 50,000');
    expect(data[0].body).toContain('@heavy (heavy@example.com) 9,000');
    expect(data[0].body).toContain('@light (light@example.com) 4,200');
    expect(data[0].body).toContain('10,000 remain');

    expect(mocks.findUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { day: new Date('2026-12-11T00:00:00.000Z') },
        take: 5,
      })
    );

    expect(mocks.sendAlertEmail).toHaveBeenCalledWith(
      'owner@example.com',
      expect.objectContaining({
        threshold: 80,
        used: 40_000,
        limit: 50_000,
        consumers: [
          { username: 'heavy', email: 'heavy@example.com', count: 9000 },
          { username: 'light', email: 'light@example.com', count: 4200 },
        ],
      })
    );
    expect(mocks.updateAlert).toHaveBeenCalledWith({
      where: { id: 'alert-1' },
      data: { sentAt: expect.any(Date) },
    });
  });

  it('does not repeat a threshold that this process already delivered', async () => {
    await notifyCrawlUsageThresholds([80], 40_000, resetAt(19));
    await notifyCrawlUsageThresholds([80], 40_500, resetAt(19));

    expect(mocks.createAlert).toHaveBeenCalledTimes(1);
    expect(mocks.createNotifications).toHaveBeenCalledTimes(1);
  });

  it('skips the 80% row when it was already sent and reports the 100% block', async () => {
    mocks.createAlert
      .mockRejectedValueOnce(uniqueViolation())
      .mockResolvedValueOnce({ id: 'alert-100' });
    mocks.findAlert.mockResolvedValue({
      id: 'alert-80',
      sentAt: new Date(),
      createdAt: new Date(),
    });

    await notifyCrawlUsageThresholds([80, 100], 50_000, resetAt(13));

    expect(mocks.createNotifications).toHaveBeenCalledTimes(1);
    const data = mocks.createNotifications.mock.calls[0][0].data;
    expect(data[0].title).toBe('Crawl4AI shared daily cap reached');
    expect(data[0].body).toContain('blocked until 00:00 UTC');
    expect(mocks.updateAlert).toHaveBeenCalledWith({
      where: { id: 'alert-100' },
      data: { sentAt: expect.any(Date) },
    });
    expect(mocks.sendAlertEmail).not.toHaveBeenCalled();
  });

  it('marks the alert sent when the instance has no active owner', async () => {
    mocks.findOwners.mockResolvedValue([]);

    await notifyCrawlUsageThresholds([80], 40_000, resetAt(14));

    expect(mocks.createNotifications).not.toHaveBeenCalled();
    expect(mocks.sendAlertEmail).not.toHaveBeenCalled();
    expect(mocks.updateAlert).toHaveBeenCalledWith({
      where: { id: 'alert-1' },
      data: { sentAt: expect.any(Date) },
    });
  });

  it('takes over a stale unsent claim and reports the actual percentage', async () => {
    mocks.createAlert
      .mockRejectedValueOnce(uniqueViolation())
      .mockResolvedValueOnce({ id: 'alert-retry' });
    mocks.findAlert.mockResolvedValue({
      id: 'alert-stale',
      sentAt: null,
      createdAt: new Date(Date.now() - 11 * 60 * 1000),
    });

    await notifyCrawlUsageThresholds([80], 42_000, resetAt(15));

    expect(mocks.deleteAlerts).toHaveBeenCalledWith({
      where: { id: 'alert-stale', sentAt: null },
    });
    expect(mocks.createNotifications).toHaveBeenCalledTimes(1);
    const body = mocks.createNotifications.mock.calls[0][0].data[0].body;
    expect(body).toContain('42,000 of 50,000');
    expect(body).toContain('84%');
  });

  it('still notifies when the top-account query fails', async () => {
    mocks.findUsage.mockRejectedValue(new Error('database unavailable'));

    await notifyCrawlUsageThresholds([80], 40_000, resetAt(16));

    expect(mocks.createNotifications).toHaveBeenCalledTimes(1);
    expect(mocks.createNotifications.mock.calls[0][0].data[0].body).toContain(
      'No account usage was recorded'
    );
  });

  it('does not reject when the owner email fails', async () => {
    mocks.isEmailConfigured.mockReturnValue(true);
    mocks.sendAlertEmail.mockRejectedValue(new Error('SMTP down'));

    await expect(notifyCrawlUsageThresholds([80], 40_000, resetAt(17))).resolves.toBeUndefined();
    expect(mocks.createNotifications).toHaveBeenCalledTimes(1);
    expect(mocks.updateAlert).toHaveBeenCalled();
  });

  it('releases the claim when the in-app notice cannot be written', async () => {
    mocks.createNotifications.mockRejectedValue(new Error('database write failed'));

    await notifyCrawlUsageThresholds([80], 40_000, resetAt(18));

    expect(mocks.deleteAlerts).toHaveBeenCalledWith({
      where: { id: 'alert-1', sentAt: null },
    });
  });
});
