import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CRAWL4AI_CLOUD_URL,
  normalizeCrawlerUrl,
  resolveCrawlerConnection,
  saveCrawlerSettings,
} from '@/lib/products/crawl4ai-settings';

const { findMany, upsert, transaction } = vi.hoisted(() => ({
  findMany: vi.fn(),
  upsert: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    instanceSetting: { findMany, upsert },
    $transaction: transaction,
  },
}));

vi.mock('@/lib/security/secrets', () => ({
  encryptSecret: vi.fn((value: string) => ({ encrypted: value, iv: 'iv', authTag: 'tag' })),
  decryptSecret: vi.fn(() => 'stored-token'),
}));

let previousCrawlerUrl: string | undefined;
let previousCrawlerKey: string | undefined;
let previousCrawlerToken: string | undefined;

beforeEach(() => {
  previousCrawlerUrl = process.env.CRAWL4AI_URL;
  previousCrawlerKey = process.env.CRAWL4AI_API_KEY;
  previousCrawlerToken = process.env.CRAWL4AI_API_TOKEN;
  vi.clearAllMocks();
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

  it('clears the stored token when the self-hosted URL changes', async () => {
    findMany.mockResolvedValue([
      { key: 'crawl4ai.provider', value: 'self-hosted' },
      { key: 'crawl4ai.selfHostedUrl', value: 'http://old-crawler:11235' },
      {
        key: 'crawl4ai.selfHostedApiKey',
        value: JSON.stringify({ encrypted: 'x', iv: 'iv', authTag: 'tag' }),
      },
    ]);
    upsert.mockResolvedValue({});
    transaction.mockResolvedValue([]);

    const saved = await saveCrawlerSettings({
      provider: 'self-hosted',
      selfHostedUrl: 'http://new-crawler:11235',
      apiKey: null,
    });

    expect(saved.selfHostedApiKey).toBeNull();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ key: 'crawl4ai.selfHostedApiKey', value: '' }),
      })
    );
  });

  it('keeps the stored token when the self-hosted URL is unchanged', async () => {
    findMany.mockResolvedValue([
      { key: 'crawl4ai.provider', value: 'self-hosted' },
      { key: 'crawl4ai.selfHostedUrl', value: 'http://old-crawler:11235' },
      {
        key: 'crawl4ai.selfHostedApiKey',
        value: JSON.stringify({ encrypted: 'x', iv: 'iv', authTag: 'tag' }),
      },
    ]);
    upsert.mockResolvedValue({});
    transaction.mockResolvedValue([]);

    const saved = await saveCrawlerSettings({
      provider: 'self-hosted',
      selfHostedUrl: 'http://old-crawler:11235/',
      apiKey: null,
    });

    expect(saved.selfHostedApiKey).toBe('stored-token');
    expect(upsert).not.toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ key: 'crawl4ai.selfHostedApiKey' }),
      })
    );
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
