/**
 * Per-account API keys for the shared self-hosted Crawl4AI crawler.
 *
 * Every account gets a key when it is created; accounts that predate this
 * feature create one from Settings → Providers. The plaintext is encrypted at
 * rest so the account can reveal or copy it later, and a SHA-256 hash is stored
 * for the crawler's verification endpoint (`/api/crawl4ai/verify`), which is
 * what lets a publicly reachable crawler stay locked to DerList accounts.
 */

import { createHash, randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma';
import { decryptSecret, encryptSecret } from '@/lib/security/secrets';

const KEY_PREFIX = 'dl4_';

export interface Crawl4AIAccountKey {
  key: string;
  prefix: string;
  createdAt: Date;
}

export interface Crawl4AIAccountKeySummary {
  hasKey: boolean;
  prefix: string | null;
  createdAt: Date | null;
}

export function hashCrawl4AIKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

function buildKey(): string {
  return `${KEY_PREFIX}${randomBytes(24).toString('hex')}`;
}

/** Issue (or rotate) the key for an account. The plaintext is returned once. */
export async function issueCrawl4AIKey(userId: string): Promise<Crawl4AIAccountKey> {
  const key = buildKey();
  const encrypted = encryptSecret(key);
  const prefix = key.slice(0, 12);
  const createdAt = new Date();

  await prisma.user.update({
    where: { id: userId },
    data: {
      crawl4aiApiKey: encrypted.encrypted,
      crawl4aiApiKeyIv: encrypted.iv,
      crawl4aiApiKeyTag: encrypted.authTag,
      crawl4aiApiKeyHash: hashCrawl4AIKey(key),
      crawl4aiApiKeyPrefix: prefix,
      crawl4aiApiKeyCreatedAt: createdAt,
    },
  });

  return { key, prefix, createdAt };
}

/** Create a key only when the account has none (legacy accounts, signup). */
export async function ensureCrawl4AIKey(userId: string): Promise<void> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { crawl4aiApiKeyHash: true },
  });
  if (existing?.crawl4aiApiKeyHash) return;
  await issueCrawl4AIKey(userId);
}

/** Reveal the stored key for its owner, or null when it cannot be decrypted. */
export async function getUserCrawl4AIKey(userId: string): Promise<Crawl4AIAccountKey | null> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      crawl4aiApiKey: true,
      crawl4aiApiKeyIv: true,
      crawl4aiApiKeyTag: true,
      crawl4aiApiKeyPrefix: true,
      crawl4aiApiKeyCreatedAt: true,
    },
  });

  if (!row?.crawl4aiApiKey || !row.crawl4aiApiKeyIv || !row.crawl4aiApiKeyTag) return null;

  try {
    return {
      key: decryptSecret(row.crawl4aiApiKey, row.crawl4aiApiKeyIv, row.crawl4aiApiKeyTag),
      prefix: row.crawl4aiApiKeyPrefix ?? '',
      createdAt: row.crawl4aiApiKeyCreatedAt ?? new Date(0),
    };
  } catch {
    return null;
  }
}

/** What settings may show without decrypting the key. */
export async function getCrawl4AIKeySummary(userId: string): Promise<Crawl4AIAccountKeySummary> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { crawl4aiApiKeyHash: true, crawl4aiApiKeyPrefix: true, crawl4aiApiKeyCreatedAt: true },
  });

  return {
    hasKey: Boolean(row?.crawl4aiApiKeyHash),
    prefix: row?.crawl4aiApiKeyPrefix ?? null,
    createdAt: row?.crawl4aiApiKeyCreatedAt ?? null,
  };
}

export interface VerifiedCrawl4AIKey {
  userId: string;
}

/** Authenticate a crawler request; disabled accounts are rejected. */
export async function verifyCrawl4AIKey(key: string): Promise<VerifiedCrawl4AIKey | null> {
  if (!key.startsWith(KEY_PREFIX) || key.length < 32) return null;

  const user = await prisma.user.findUnique({
    where: { crawl4aiApiKeyHash: hashCrawl4AIKey(key) },
    select: { id: true, disabled: true },
  });

  if (!user || user.disabled) return null;
  return { userId: user.id };
}
