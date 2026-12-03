import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithCrawl4AI, type Crawl4AIConfig } from '@/lib/products/crawl4ai';

vi.mock('@/lib/security/safe-fetch', () => ({
  safeFetch: vi.fn(),
  assertSafeUrl: (raw: string) => new URL(raw),
  assertPublicHost: vi.fn().mockResolvedValue(undefined),
}));

const CLOUD: Crawl4AIConfig = {
  baseUrl: 'https://api.crawl4ai.com',
  apiKey: 'sk_live_test',
  timeoutMs: 30_000,
  mode: 'cloud',
};

function cloudPayload(html: string) {
  return {
    tool: 'scrape',
    request_id: 'req_test',
    took_ms: 12,
    usage: { credits: 0.05 },
    data: { ok: true, html, markdown: '# page', engine: 'cache' },
  };
}

describe('Crawl4AI Cloud client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  it('posts to /tools/scrape and reads data.html', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify(cloudPayload('<html><title>Product</title></html>')), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const result = await fetchWithCrawl4AI('https://shop.test/product', CLOUD);

    expect(result.html).toContain('<title>Product</title>');
    expect(result.finalUrl).toBe('https://shop.test/product');
    expect(result.status).toBe(200);

    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe('https://api.crawl4ai.com/tools/scrape');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk_live_test');
    expect(JSON.parse(String(init?.body))).toEqual({
      url: 'https://shop.test/product',
      format: 'both',
    });
  });

  it('throws when the Cloud reply carries no HTML', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ tool: 'scrape', data: { ok: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(fetchWithCrawl4AI('https://shop.test/product', CLOUD)).rejects.toThrow(
      /no page HTML/
    );
  });

  it('throws when Cloud reports a failed scrape', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ tool: 'scrape', data: { ok: false } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(fetchWithCrawl4AI('https://shop.test/product', CLOUD)).rejects.toThrow(
      /could not read the page/
    );
  });
});
