/**
 * Integration tests for the Crawl4AI page fetcher.
 *
 * These tests drive the real client against local HTTP servers, so the request
 * that is sent, the timeout/abort behaviour and the JSON parsing are exercised
 * over a socket instead of a mocked `fetch`.
 *
 * Only the SSRF policy layer is replaced: the production guard deliberately
 * rejects loopback hosts and non-standard ports, which is exactly what a local
 * test server needs. The guard itself has dedicated coverage in
 * `tests/security/safe-fetch.test.ts`.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithCrawl4AI } from '@/lib/products/crawl4ai';
import { fetchProductPage } from '@/lib/products/fetch';

// Crawler settings live in the database; these tests cover the env/direct path.
vi.mock('@/lib/products/crawl4ai-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/products/crawl4ai-settings')>()),
  loadCrawlerSettings: vi.fn().mockResolvedValue(null),
}));

const safeFetchState = vi.hoisted(() => ({ calls: 0 }));

vi.mock('@/lib/security/safe-fetch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/security/safe-fetch')>();

  return {
    ...actual,
    assertSafeUrl: (raw: string) => new URL(raw),
    assertPublicHost: async () => undefined,
    safeFetch: async (rawUrl: string, init?: RequestInit) => {
      safeFetchState.calls += 1;
      return fetch(rawUrl, { ...init, redirect: 'manual' });
    },
  };
});

const ENV_KEYS = [
  'CRAWL4AI_URL',
  'CRAWL4AI_API_KEY',
  'CRAWL4AI_API_TOKEN',
  'CRAWL4AI_TIMEOUT_MS',
] as const;

interface RecordedRequest {
  method: string;
  path: string;
  headers: IncomingMessage['headers'];
  body: string;
}

interface FakeServer {
  url: string;
  requests: RecordedRequest[];
  close: () => Promise<void>;
}

type RequestHandler = (
  request: IncomingMessage,
  response: ServerResponse,
  body: string
) => void | Promise<void>;

const openServers: FakeServer[] = [];

async function startServer(handler: RequestHandler): Promise<FakeServer> {
  const requests: RecordedRequest[] = [];
  const sockets = new Set<Socket>();

  const server = createServer((request, response) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk: string) => {
      body += chunk;
    });
    request.on('end', () => {
      requests.push({
        method: request.method ?? '',
        path: request.url ?? '',
        headers: request.headers,
        body,
      });
      void handler(request, response, body);
    });
  });

  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address() as AddressInfo;
  const fakeServer: FakeServer = {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };

  openServers.push(fakeServer);
  return fakeServer;
}

function sendJson(response: ServerResponse, payload: unknown, status = 200): void {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  response.end(body);
}

function sendHtml(response: ServerResponse, html: string, status = 200): void {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
  });
  response.end(html);
}

function clearEnv(): void {
  for (const key of ENV_KEYS) delete process.env[key];
}

describe('Crawl4AI over HTTP', () => {
  beforeEach(() => {
    clearEnv();
    safeFetchState.calls = 0;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(async () => {
    clearEnv();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await Promise.all(openServers.splice(0).map((server) => server.close()));
  });

  it('crawls a product page through a self-hosted Crawl4AI server', async () => {
    const crawler = await startServer((_request, response) => {
      sendJson(response, {
        success: true,
        results: [
          {
            success: true,
            url: 'https://shop.test/gpu',
            redirected_url: 'https://shop.test/gpu?from=crawl4ai',
            status_code: 200,
            html: '<html><title>RTX 5090</title></html>',
          },
        ],
      });
    });

    process.env.CRAWL4AI_URL = crawler.url;
    process.env.CRAWL4AI_API_KEY = 'self-hosted-token';

    const result = await fetchProductPage('https://shop.test/gpu');

    expect(result).toEqual({
      html: '<html><title>RTX 5090</title></html>',
      finalUrl: 'https://shop.test/gpu?from=crawl4ai',
      status: 200,
    });
    expect(safeFetchState.calls).toBe(0);
    expect(crawler.requests).toHaveLength(1);

    const [request] = crawler.requests;
    expect(request.method).toBe('POST');
    expect(request.path).toBe('/crawl');
    expect(request.headers.authorization).toBe('Bearer self-hosted-token');
    expect(JSON.parse(request.body)).toEqual({
      urls: ['https://shop.test/gpu'],
      crawler_config: {
        type: 'CrawlerRunConfig',
        params: { cache_mode: 'bypass', stream: false },
      },
    });
  });

  it('scrapes through the Cloud /tools/scrape endpoint', async () => {
    const crawler = await startServer((_request, response) => {
      sendJson(response, {
        success: true,
        data: {
          ok: true,
          html: '<html>cloud page</html>',
          final_url: 'https://shop.test/gpu?cloud=1',
          status_code: 200,
        },
      });
    });

    process.env.CRAWL4AI_URL = 'https://api.crawl4ai.com';
    process.env.CRAWL4AI_API_KEY = 'cloud-token';

    // Cloud mode is selected by the Crawl4AI hostname, so route that hostname
    // to the local fake server while keeping the HTTP request real.
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.origin !== 'https://api.crawl4ai.com') {
        throw new Error(`Unexpected fetch to ${url.toString()}`);
      }
      return realFetch(new URL(`${url.pathname}${url.search}`, crawler.url), init);
    });

    const result = await fetchProductPage('https://shop.test/gpu');

    expect(result).toEqual({
      html: '<html>cloud page</html>',
      finalUrl: 'https://shop.test/gpu?cloud=1',
      status: 200,
    });
    expect(safeFetchState.calls).toBe(0);
    expect(crawler.requests).toHaveLength(1);

    const [request] = crawler.requests;
    expect(request.method).toBe('POST');
    expect(request.path).toBe('/tools/scrape');
    expect(request.headers.authorization).toBe('Bearer cloud-token');
    expect(JSON.parse(request.body)).toEqual({
      url: 'https://shop.test/gpu',
      format: 'both',
    });
  });

  it('aborts a Crawl4AI request that exceeds the configured timeout', async () => {
    const crawler = await startServer(() => {
      // Never respond: the client must abort on its own timeout.
    });

    const startedAt = Date.now();
    let error: unknown;

    try {
      await fetchWithCrawl4AI('https://shop.test/gpu', {
        baseUrl: crawler.url,
        mode: 'self-hosted',
        timeoutMs: 150,
      });
    } catch (caught) {
      error = caught;
    }

    expect((error as { name?: string } | undefined)?.name).toBe('AbortError');
    expect(Date.now() - startedAt).toBeLessThan(2000);
    expect(crawler.requests).toHaveLength(1);
  });

  it('falls back to a direct request when Crawl4AI times out', async () => {
    const crawler = await startServer(() => {
      // Never respond so fetchProductPage has to fall back.
    });
    const page = await startServer((_request, response) => {
      sendHtml(response, '<html><title>Direct page</title></html>');
    });

    process.env.CRAWL4AI_URL = crawler.url;
    process.env.CRAWL4AI_TIMEOUT_MS = '150';

    const startedAt = Date.now();
    const result = await fetchProductPage(`${page.url}/gpu`);

    expect(result).toEqual({
      html: '<html><title>Direct page</title></html>',
      finalUrl: `${page.url}/gpu`,
      status: 200,
    });
    expect(Date.now() - startedAt).toBeLessThan(2000);
    expect(safeFetchState.calls).toBe(1);
    expect(crawler.requests).toHaveLength(1);
    expect(page.requests).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledWith(
      '[products] Crawl4AI fetch failed; using a direct request:',
      expect.stringMatching(/abort/i)
    );
  });

  it('falls back to a direct request when Crawl4AI returns an error status', async () => {
    const crawler = await startServer((_request, response) => {
      response.writeHead(503, { 'Content-Type': 'text/plain' });
      response.end('crawler unavailable');
    });
    const page = await startServer((_request, response) => {
      sendHtml(response, '<html><title>Direct after 503</title></html>');
    });

    process.env.CRAWL4AI_URL = crawler.url;

    const result = await fetchProductPage(`${page.url}/product/1`);

    expect(result.html).toBe('<html><title>Direct after 503</title></html>');
    expect(result.finalUrl).toBe(`${page.url}/product/1`);
    expect(safeFetchState.calls).toBe(1);
    expect(crawler.requests).toHaveLength(1);
    expect(page.requests).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledWith(
      '[products] Crawl4AI fetch failed; using a direct request:',
      'Crawl4AI request failed (503).'
    );
  });

  it('falls back when Crawl4AI responds without page HTML', async () => {
    const crawler = await startServer((_request, response) => {
      sendJson(response, { success: true, results: [] });
    });
    const page = await startServer((_request, response) => {
      sendHtml(response, '<html><title>Direct after empty result</title></html>');
    });

    process.env.CRAWL4AI_URL = crawler.url;

    const result = await fetchProductPage(`${page.url}/product/2`);

    expect(result.html).toBe('<html><title>Direct after empty result</title></html>');
    expect(safeFetchState.calls).toBe(1);
    expect(crawler.requests).toHaveLength(1);
    expect(console.warn).toHaveBeenCalledWith(
      '[products] Crawl4AI fetch failed; using a direct request:',
      'Crawl4AI returned no page result.'
    );
  });
});
