import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnsafeUrlError } from '@/lib/security/safe-fetch';
import { GET, POST } from '@/app/api/v1/crawl/route';

const {
  authenticate,
  consumeQuota,
  getQuota,
  getConfig,
  fetchPage,
  runPipeline,
  assertPublicHost,
  afterCallbacks,
  notifyThresholds,
} = vi.hoisted(() => ({
  authenticate: vi.fn(),
  consumeQuota: vi.fn(),
  getQuota: vi.fn(),
  getConfig: vi.fn(),
  fetchPage: vi.fn(),
  runPipeline: vi.fn(),
  assertPublicHost: vi.fn(),
  afterCallbacks: [] as Array<() => unknown>,
  notifyThresholds: vi.fn(),
}));

vi.mock('next/server', () => ({
  after: (callback: () => unknown) => {
    afterCallbacks.push(callback);
  },
}));

vi.mock('@/lib/api/crawl-alerts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/crawl-alerts')>();
  return { ...actual, notifyCrawlUsageThresholds: notifyThresholds };
});

vi.mock('@/lib/api/tokens', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/tokens')>();
  return { ...actual, authenticateApiRequest: authenticate };
});

vi.mock('@/lib/api/crawl-quota', () => ({
  CRAWL_DAILY_LIMIT: 5000,
  CRAWL_INSTANCE_DAILY_LIMIT: 50000,
  utcDayStart: (now: Date) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
  consumeCrawlQuota: consumeQuota,
  getCrawlQuota: getQuota,
}));

vi.mock('@/lib/products/crawl4ai', () => ({
  getCrawl4AIConfig: getConfig,
  fetchWithCrawl4AI: fetchPage,
}));

vi.mock('@/lib/products/engine', () => ({
  runExtractionPipeline: runPipeline,
}));

vi.mock('@/lib/security/safe-fetch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/security/safe-fetch')>();
  return { ...actual, assertPublicHost };
});

const USER = {
  id: 'user-1',
  username: 'tester',
  displayName: 'Tester',
  email: 'tester@example.com',
  role: 'USER',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const QUOTA = {
  limit: 5000,
  used: 1,
  remaining: 4999,
  resetAt: new Date('2026-12-12T00:00:00.000Z'),
  instanceLimit: 50000,
  instanceUsed: 10,
  instanceRemaining: 49990,
};

const EXTRACTION = {
  title: 'Test product',
  description: 'A product',
  price: 19.99,
  currency: 'USD',
  image: 'https://example.com/image.jpg',
  gallery: [],
  brand: 'Test',
  sku: null,
  mpn: null,
  gtin: null,
  inStock: true,
  availability: null,
  retailer: null,
  confidence: 90,
  priceSource: 'json-ld',
  needsReview: false,
  priceCandidates: [],
};

function request(method: string, body?: unknown, url = 'https://derlist.test/api/v1/crawl') {
  return new Request(url, {
    method,
    headers: {
      authorization: 'Bearer dl_test',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  afterCallbacks.length = 0;
  notifyThresholds.mockReset();
  authenticate.mockResolvedValue(USER);
  consumeQuota.mockResolvedValue({ ...QUOTA, allowed: true, blockedBy: null });
  getQuota.mockResolvedValue(QUOTA);
  assertPublicHost.mockResolvedValue(undefined);
  getConfig.mockResolvedValue({
    baseUrl: 'http://crawler:11235',
    mode: 'self-hosted',
    timeoutMs: 1000,
  });
  fetchPage.mockResolvedValue({
    html: '<html><title>Test product</title></html>',
    finalUrl: 'https://example.com/product',
    status: 200,
  });
  runPipeline.mockResolvedValue(EXTRACTION);
});

describe('POST /api/v1/crawl', () => {
  it('returns the page and product fields', async () => {
    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.success).toBe(true);
    expect(payload.data.title).toBe('Test product');
    expect(payload.data.html).toContain('<html>');
    expect(payload.usage.remaining).toBe(4999);
    expect(payload.usage.instance).toMatchObject({
      limit: 50000,
      used: 10,
      remaining: 49990,
    });
    expect(response.headers.get('x-ratelimit-limit')).toBe('5000');
    expect(response.headers.get('x-ratelimit-remaining')).toBe('4999');
    expect(afterCallbacks).toHaveLength(0);
  });

  it('schedules an owner alert when shared usage is above the 80% threshold', async () => {
    consumeQuota.mockResolvedValue({
      ...QUOTA,
      instanceUsed: 45000,
      instanceRemaining: 5000,
      allowed: true,
      blockedBy: null,
    });

    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(200);
    expect(afterCallbacks).toHaveLength(1);
    await (afterCallbacks[0] as () => Promise<void>)();
    expect(notifyThresholds).toHaveBeenCalledWith([80], 45000, QUOTA.resetAt);
  });

  it('schedules the 100% alert when the shared cap blocks the request', async () => {
    consumeQuota.mockResolvedValue({
      ...QUOTA,
      instanceUsed: 50000,
      instanceRemaining: 0,
      allowed: false,
      blockedBy: 'instance',
    });

    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(429);
    expect(afterCallbacks).toHaveLength(1);
    await (afterCallbacks[0] as () => Promise<void>)();
    expect(notifyThresholds).toHaveBeenCalledWith([80, 100], 50000, QUOTA.resetAt);
  });

  it('decodes HTML entities in the image and description', async () => {
    runPipeline.mockResolvedValue({
      ...EXTRACTION,
      description: 'The 6.9&quot; display &amp; more',
      image: 'https://target.scene7.com/is/image/Target/GUEST_1?wid=100&amp;hei=100',
    });

    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data.description).toBe('The 6.9" display & more');
    expect(payload.data.image).toBe(
      'https://target.scene7.com/is/image/Target/GUEST_1?wid=100&hei=100'
    );
  });

  it('omits HTML when includeHtml is false', async () => {
    const response = await POST(
      request('POST', { url: 'https://example.com/product', includeHtml: false })
    );

    const payload = await response.json();
    expect(payload.data.html).toBeUndefined();
    expect(payload.data.title).toBe('Test product');
  });

  it('returns 429 when the daily account limit is reached', async () => {
    consumeQuota.mockResolvedValue({
      ...QUOTA,
      used: 5000,
      remaining: 0,
      allowed: false,
      blockedBy: 'account',
    });

    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBeTruthy();
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining('Daily Crawl4AI limit'),
      usage: { limit: 5000, used: 5000, remaining: 0 },
    });
  });

  it('returns 429 when the shared safety cap is reached', async () => {
    consumeQuota.mockResolvedValue({
      ...QUOTA,
      used: 100,
      remaining: 4900,
      instanceUsed: 50000,
      instanceRemaining: 0,
      allowed: false,
      blockedBy: 'instance',
    });

    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(429);
    expect(response.headers.get('x-ratelimit-limit')).toBe('50000');
    expect(response.headers.get('x-ratelimit-remaining')).toBe('0');
    expect(response.headers.get('retry-after')).toBeTruthy();
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining('shared Crawl4AI crawler'),
      usage: {
        limit: 5000,
        used: 100,
        remaining: 4900,
        instance: { limit: 50000, used: 50000, remaining: 0 },
      },
    });
  });

  it('returns 503 when the crawler is not configured', async () => {
    getConfig.mockResolvedValue(null);

    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(503);
    expect(consumeQuota).not.toHaveBeenCalled();
  });

  it('rejects a private URL before using quota', async () => {
    const response = await POST(request('POST', { url: 'http://127.0.0.1/product' }));

    expect(response.status).toBe(400);
    expect(consumeQuota).not.toHaveBeenCalled();
  });

  it('returns 400 without using quota when the host resolves private', async () => {
    assertPublicHost.mockRejectedValue(
      new UnsafeUrlError('URL points to a private or internal address.')
    );

    const response = await POST(request('POST', { url: 'https://internal.example.com/product' }));

    expect(response.status).toBe(400);
    expect(consumeQuota).not.toHaveBeenCalled();
  });

  it('returns a JSON 422 when the crawler cannot read the page', async () => {
    fetchPage.mockRejectedValue(new Error('Crawl4AI returned no page result.'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const response = await POST(request('POST', { url: 'https://example.com/product' }));

      expect(response.status).toBe(422);
      expect(response.headers.get('content-type')).toContain('application/json');
      await expect(response.json()).resolves.toMatchObject({
        success: false,
        error: expect.stringContaining('could not read this page'),
        usage: { limit: 5000, used: 1, remaining: 4999 },
      });
    } finally {
      warn.mockRestore();
    }
  });

  it('returns 401 without a valid token', async () => {
    authenticate.mockResolvedValue(null);

    const response = await POST(request('POST', { url: 'https://example.com/product' }));

    expect(response.status).toBe(401);
  });
});

describe('GET /api/v1/crawl', () => {
  it('returns usage without a URL', async () => {
    const response = await GET(request('GET'));

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data.limit).toBe(5000);
    expect(payload.data.used).toBe(1);
    expect(payload.data.instance).toMatchObject({
      limit: 50000,
      used: 10,
      remaining: 49990,
    });
    expect(consumeQuota).not.toHaveBeenCalled();
  });

  it('crawls a URL from the query string', async () => {
    const response = await GET(
      request(
        'GET',
        undefined,
        'https://derlist.test/api/v1/crawl?url=https%3A%2F%2Fexample.com%2Fproduct'
      )
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.data.finalUrl).toBe('https://example.com/product');
  });
});
