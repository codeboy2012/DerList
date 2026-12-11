import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCrawl4AIConfig } from '@/lib/products/crawl4ai';
import { fetchProductPage } from '@/lib/products/fetch';

// Crawler settings live in the database; these tests cover the env/direct path.
vi.mock('@/lib/products/crawl4ai-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/products/crawl4ai-settings')>()),
  loadCrawlerSettings: vi.fn().mockResolvedValue(null),
}));

const safeFetchMock = vi.hoisted(() => vi.fn());
const assertPublicHostMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/security/safe-fetch', () => ({
  safeFetch: safeFetchMock,
  assertSafeUrl: (raw: string) => new URL(raw),
  assertPublicHost: assertPublicHostMock,
}));

const ENV_KEYS = [
  'CRAWL4AI_URL',
  'CRAWL4AI_API_KEY',
  'CRAWL4AI_API_TOKEN',
  'CRAWL4AI_TIMEOUT_MS',
] as const;

function clearEnv() {
  for (const key of ENV_KEYS) delete process.env[key];
}

describe('Crawl4AI page fetching', () => {
  beforeEach(() => {
    clearEnv();
    assertPublicHostMock.mockReset().mockResolvedValue(undefined);
    safeFetchMock.mockReset();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    clearEnv();
    vi.unstubAllGlobals();
  });

  it('is disabled until CRAWL4AI_URL is set', async () => {
    await expect(getCrawl4AIConfig()).resolves.toBeNull();
  });

  it('prefers a self-hosted Crawl4AI crawl for product pages', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    process.env.CRAWL4AI_API_KEY = 'test-token';
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          results: [
            {
              success: true,
              html: '<html><title>GPU</title></html>',
              url: 'https://shop.test/gpu',
              status_code: 200,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await fetchProductPage('https://shop.test/gpu');

    expect(result).toEqual({
      html: '<html><title>GPU</title></html>',
      finalUrl: 'https://shop.test/gpu',
      status: 200,
    });
    expect(safeFetchMock).not.toHaveBeenCalled();

    const [requestUrl, requestInit] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestUrl)).toBe('http://crawl4ai.test:11235/crawl');
    expect((requestInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer test-token'
    );
    const body = JSON.parse(String(requestInit?.body));
    expect(body.urls).toEqual(['https://shop.test/gpu']);
    expect(body.crawler_config).toEqual({ cache_mode: 'bypass', stream: false });
  });

  it('uses Crawl4AI Cloud when pointed at api.crawl4ai.com', async () => {
    process.env.CRAWL4AI_URL = 'https://api.crawl4ai.com';
    process.env.CRAWL4AI_API_KEY = 'sk_live_test';
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ data: { ok: true, html: '<html>cloud</html>' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await fetchProductPage('https://shop.test/gpu');

    expect(result.html).toBe('<html>cloud</html>');
    const [requestUrl, requestInit] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestUrl)).toBe('https://api.crawl4ai.com/tools/scrape');
    expect(JSON.parse(String(requestInit?.body))).toEqual({
      url: 'https://shop.test/gpu',
      format: 'both',
    });
  });

  it('falls back to a direct fetch when Crawl4AI fails', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    vi.mocked(fetch).mockResolvedValue(new Response('down', { status: 503 }));
    safeFetchMock.mockResolvedValue(
      new Response('<html>direct</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    const result = await fetchProductPage('https://shop.test/gpu');

    expect(result.html).toBe('<html>direct</html>');
    expect(safeFetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the direct fetch path when Crawl4AI is disabled', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    safeFetchMock.mockResolvedValue(
      new Response('<html>direct</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    const result = await fetchProductPage('https://shop.test/gpu', {
      preferCrawl4AI: false,
    });

    expect(result.html).toBe('<html>direct</html>');
    expect(fetch).not.toHaveBeenCalled();
    expect(safeFetchMock).toHaveBeenCalledTimes(1);
  });
});
