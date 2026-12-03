import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ensureCrawl4AIKey,
  hashCrawl4AIKey,
  issueCrawl4AIKey,
  verifyCrawl4AIKey,
} from '@/lib/products/crawl4ai-account-key';

const findUnique = vi.fn();
const update = vi.fn();

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      update: (...args: unknown[]) => update(...args),
    },
  },
}));

process.env.PROVIDER_ENCRYPTION_KEY = 'a'.repeat(64);

describe('Crawl4AI account keys', () => {
  beforeEach(() => {
    findUnique.mockReset();
    update.mockReset().mockResolvedValue({});
  });

  it('issues a dl4_ key, stores its hash and prefix, and encrypts the key', async () => {
    const issued = await issueCrawl4AIKey('user-1');

    expect(issued.key).toMatch(/^dl4_[0-9a-f]{48}$/);
    expect(issued.prefix).toBe(issued.key.slice(0, 12));

    const [{ where, data }] = update.mock.calls[0] as [
      { where: { id: string }; data: Record<string, string> },
    ];
    expect(where).toEqual({ id: 'user-1' });
    expect(data.crawl4aiApiKeyHash).toBe(hashCrawl4AIKey(issued.key));
    expect(data.crawl4aiApiKeyPrefix).toBe(issued.prefix);
    expect(data.crawl4aiApiKey).not.toContain(issued.key);
    expect(data.crawl4aiApiKeyIv).toBeTruthy();
    expect(data.crawl4aiApiKeyTag).toBeTruthy();
  });

  it('does not create a second key for an account that has one', async () => {
    findUnique.mockResolvedValue({ crawl4aiApiKeyHash: 'existing' });

    await ensureCrawl4AIKey('user-1');

    expect(update).not.toHaveBeenCalled();
  });

  it('verifies a live key by hash and rejects disabled accounts', async () => {
    findUnique.mockResolvedValue({ id: 'user-1', disabled: false });
    const key = `dl4_${'b'.repeat(48)}`;

    await expect(verifyCrawl4AIKey(key)).resolves.toEqual({ userId: 'user-1' });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { crawl4aiApiKeyHash: hashCrawl4AIKey(key) } })
    );

    findUnique.mockResolvedValue({ id: 'user-1', disabled: true });
    await expect(verifyCrawl4AIKey(key)).resolves.toBeNull();
  });

  it('rejects malformed keys without querying the database', async () => {
    await expect(verifyCrawl4AIKey('nope')).resolves.toBeNull();
    await expect(verifyCrawl4AIKey('dl4_short')).resolves.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });
});
