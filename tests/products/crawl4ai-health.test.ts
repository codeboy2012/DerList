import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkCrawl4AIHealth } from '@/lib/products/crawl4ai';

// Crawler settings live in the database; these tests cover the env/direct path.
vi.mock('@/lib/products/crawl4ai-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/products/crawl4ai-settings')>()),
  loadCrawlerSettings: vi.fn().mockResolvedValue(null),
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

describe('Crawl4AI health check', () => {
  beforeEach(() => {
    clearEnv();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    clearEnv();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('reports an unconfigured crawler without making a request', async () => {
    const result = await checkCrawl4AIHealth();

    expect(result).toEqual({
      configured: false,
      mode: null,
      reachable: false,
      latencyMs: 0,
      message: 'Crawl4AI is not configured.',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('checks a self-hosted server and never returns the token', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    process.env.CRAWL4AI_API_KEY = 'super-secret-token';
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await checkCrawl4AIHealth();

    expect(result).toMatchObject({
      configured: true,
      mode: 'self-hosted',
      reachable: true,
    });
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(result)).not.toContain('super-secret-token');

    const [requestUrl, requestInit] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestUrl)).toBe('http://crawl4ai.test:11235/health');
    expect((requestInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer super-secret-token'
    );
  });

  it('checks Crawl4AI Cloud at /health', async () => {
    process.env.CRAWL4AI_URL = 'https://api.crawl4ai.com';
    process.env.CRAWL4AI_API_KEY = 'sk_live_test';
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await checkCrawl4AIHealth();

    expect(result).toMatchObject({ configured: true, mode: 'cloud', reachable: true });
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toBe('https://api.crawl4ai.com/health');
  });

  it('reports rejected credentials without exposing them', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    process.env.CRAWL4AI_API_KEY = 'bad-token';
    vi.mocked(fetch).mockResolvedValue(new Response('unauthorized', { status: 401 }));

    const result = await checkCrawl4AIHealth();

    expect(result).toMatchObject({
      configured: true,
      reachable: false,
      message: 'Crawl4AI rejected the API key.',
    });
    expect(JSON.stringify(result)).not.toContain('bad-token');
  });

  it('reports a non-OK health response', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    vi.mocked(fetch).mockResolvedValue(new Response('down', { status: 503 }));

    const result = await checkCrawl4AIHealth();

    expect(result).toMatchObject({
      reachable: false,
      message: 'Crawl4AI answered with HTTP 503.',
    });
  });

  it('times out a crawler that does not answer', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    vi.useFakeTimers();
    vi.mocked(fetch).mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('This operation was aborted', 'AbortError'));
          });
        })
    );

    const pending = checkCrawl4AIHealth();
    await vi.advanceTimersByTimeAsync(5_000);
    const result = await pending;

    expect(result).toMatchObject({
      configured: true,
      reachable: false,
      message: 'Crawl4AI did not answer the health check in time.',
    });
  });

  it('reports an unreachable crawler', async () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai.test:11235';
    vi.mocked(fetch).mockRejectedValue(new TypeError('fetch failed'));

    const result = await checkCrawl4AIHealth();

    expect(result).toMatchObject({
      configured: true,
      reachable: false,
      message: 'Could not reach Crawl4AI.',
    });
  });
});
