import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CRAWL4AI_CLOUD_URL,
  normalizeCrawlerUrl,
  resolveCrawlerConnection,
} from '@/lib/products/crawl4ai-settings';

let previousCrawlerUrl: string | undefined;
let previousCrawlerKey: string | undefined;
let previousCrawlerToken: string | undefined;

beforeEach(() => {
  previousCrawlerUrl = process.env.CRAWL4AI_URL;
  previousCrawlerKey = process.env.CRAWL4AI_API_KEY;
  previousCrawlerToken = process.env.CRAWL4AI_API_TOKEN;
});

afterEach(() => {
  if (previousCrawlerUrl === undefined) delete process.env.CRAWL4AI_URL;
  else process.env.CRAWL4AI_URL = previousCrawlerUrl;
  if (previousCrawlerKey === undefined) delete process.env.CRAWL4AI_API_KEY;
  else process.env.CRAWL4AI_API_KEY = previousCrawlerKey;
  if (previousCrawlerToken === undefined) delete process.env.CRAWL4AI_API_TOKEN;
  else process.env.CRAWL4AI_API_TOKEN = previousCrawlerToken;
});

describe('crawler provider settings', () => {
  it('normalises http(s) origins and rejects anything else', () => {
    expect(normalizeCrawlerUrl(' http://127.0.0.1:11235/ ')).toBe('http://127.0.0.1:11235');
    expect(normalizeCrawlerUrl('https://crawl.internal/base/')).toBe('https://crawl.internal/base');
    expect(normalizeCrawlerUrl('ftp://example.com')).toBeNull();
    expect(normalizeCrawlerUrl('not a url')).toBeNull();
  });

  it('builds a self-hosted connection from the stored URL', () => {
    const connection = resolveCrawlerConnection({
      provider: 'self-hosted',
      selfHostedUrl: 'http://127.0.0.1:11235',
      selfHostedApiKey: 'token',
      cloudApiKey: null,
    });

    expect(connection).toEqual({
      baseUrl: 'http://127.0.0.1:11235',
      apiKey: 'token',
      mode: 'self-hosted',
    });
  });

  it('uses the environment token when the stored URL matches', () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai:11235';
    process.env.CRAWL4AI_API_KEY = 'env-token';

    expect(
      resolveCrawlerConnection({
        provider: 'self-hosted',
        selfHostedUrl: 'http://crawl4ai:11235',
        selfHostedApiKey: null,
        cloudApiKey: null,
      })
    ).toEqual({
      baseUrl: 'http://crawl4ai:11235',
      apiKey: 'env-token',
      mode: 'self-hosted',
    });
  });

  it('does not use the environment token for a different self-hosted URL', () => {
    process.env.CRAWL4AI_URL = 'http://crawl4ai:11235';
    process.env.CRAWL4AI_API_KEY = 'env-token';

    expect(
      resolveCrawlerConnection({
        provider: 'self-hosted',
        selfHostedUrl: 'http://other-crawler:11235',
        selfHostedApiKey: null,
        cloudApiKey: null,
      })
    ).toEqual({
      baseUrl: 'http://other-crawler:11235',
      apiKey: undefined,
      mode: 'self-hosted',
    });
  });

  it('uses the fixed Cloud endpoint and requires a Cloud key', () => {
    expect(
      resolveCrawlerConnection({
        provider: 'cloud',
        selfHostedUrl: null,
        selfHostedApiKey: null,
        cloudApiKey: 'ck',
      })
    ).toEqual({ baseUrl: CRAWL4AI_CLOUD_URL, apiKey: 'ck', mode: 'cloud' });

    expect(
      resolveCrawlerConnection({
        provider: 'cloud',
        selfHostedUrl: null,
        selfHostedApiKey: 'token',
        cloudApiKey: null,
      })
    ).toBeNull();
  });

  it('returns null for an incomplete self-hosted setting', () => {
    expect(
      resolveCrawlerConnection({
        provider: 'self-hosted',
        selfHostedUrl: '',
        selfHostedApiKey: 'token',
        cloudApiKey: null,
      })
    ).toBeNull();
    expect(resolveCrawlerConnection(null)).toBeNull();
  });
});
