/**
 * Instance-wide Crawl4AI provider settings.
 *
 * The crawler belongs to the deployment, not to a user: one crawler is used for
 * every import, identification and price sync. The owner can switch between a
 * self-hosted server and Crawl4AI Cloud without restarting the app; the API
 * key (self-hosted token or Cloud key) is encrypted before it is stored.
 *
 * When no setting is stored, the CRAWL4AI_URL environment variables keep
 * working exactly as before.
 */

import { prisma } from '@/lib/prisma';
import { decryptSecret, encryptSecret } from '@/lib/security/secrets';

export type CrawlerProviderId = 'self-hosted' | 'cloud';

const PROVIDER_KEY = 'crawl4ai.provider';
const URL_KEY = 'crawl4ai.selfHostedUrl';
// Tokens and Cloud keys are not interchangeable, so each provider keeps its own.
const SELF_HOSTED_SECRET_KEY = 'crawl4ai.selfHostedApiKey';
const CLOUD_SECRET_KEY = 'crawl4ai.cloudApiKey';

/** Crawl4AI Cloud always uses this origin. */
export const CRAWL4AI_CLOUD_URL = 'https://api.crawl4ai.com';
/** Default local server used by the bundled Compose profile and pip server. */
export const DEFAULT_SELF_HOSTED_URL = 'http://127.0.0.1:11235';

export interface StoredCrawlerSettings {
  provider: CrawlerProviderId;
  selfHostedUrl: string | null;
  /** Decrypted token for the self-hosted server. */
  selfHostedApiKey: string | null;
  /** Decrypted Crawl4AI Cloud key. */
  cloudApiKey: string | null;
}

export interface CrawlerSettingsInput {
  provider: CrawlerProviderId;
  selfHostedUrl?: string | null;
  apiKey?: string | null;
}

/** Accept an http(s) origin and return it without a trailing slash. */
export function normalizeCrawlerUrl(value: string): string | null {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') || parsed.origin;
  } catch {
    return null;
  }
}

export interface CrawlerConnection {
  baseUrl: string;
  apiKey?: string;
  mode: CrawlerProviderId;
}

/**
 * The environment token applies only when the stored self-hosted URL points
 * at the same server. This keeps a saved setting from losing the operator's
 * token.
 */
function envSelfHostedApiKey(baseUrl: string): string | undefined {
  const envUrl = normalizeCrawlerUrl(process.env.CRAWL4AI_URL ?? '');
  if (!envUrl || envUrl !== baseUrl || envUrl === CRAWL4AI_CLOUD_URL) return undefined;
  return (
    process.env.CRAWL4AI_API_KEY?.trim() || process.env.CRAWL4AI_API_TOKEN?.trim() || undefined
  );
}

/**
 * Turn a stored setting into a connection, or null when it is incomplete:
 * self-hosted needs a URL, Cloud needs an API key.
 */
export function resolveCrawlerConnection(
  stored: StoredCrawlerSettings | null
): CrawlerConnection | null {
  if (!stored) return null;

  const baseUrl =
    stored.provider === 'cloud'
      ? CRAWL4AI_CLOUD_URL
      : normalizeCrawlerUrl(stored.selfHostedUrl ?? '');

  if (!baseUrl) return null;

  const apiKey =
    stored.provider === 'cloud'
      ? stored.cloudApiKey
      : (stored.selfHostedApiKey ?? envSelfHostedApiKey(baseUrl));
  if (stored.provider === 'cloud' && !apiKey) return null;

  return { baseUrl, apiKey: apiKey ?? undefined, mode: stored.provider };
}

export async function loadCrawlerSettings(): Promise<StoredCrawlerSettings | null> {
  const rows = await prisma.instanceSetting.findMany({
    where: {
      key: { in: [PROVIDER_KEY, URL_KEY, SELF_HOSTED_SECRET_KEY, CLOUD_SECRET_KEY] },
    },
  });
  if (rows.length === 0) return null;

  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    provider: values.get(PROVIDER_KEY) === 'cloud' ? 'cloud' : 'self-hosted',
    selfHostedUrl: values.get(URL_KEY) || null,
    selfHostedApiKey: readSecret(values.get(SELF_HOSTED_SECRET_KEY)),
    cloudApiKey: readSecret(values.get(CLOUD_SECRET_KEY)),
  };
}

export async function saveCrawlerSettings(
  input: CrawlerSettingsInput
): Promise<StoredCrawlerSettings> {
  const existing = await loadCrawlerSettings();

  const provider: CrawlerProviderId = input.provider === 'cloud' ? 'cloud' : 'self-hosted';
  const selfHostedUrl = input.selfHostedUrl?.trim() || existing?.selfHostedUrl || null;
  const previousSelfHostedUrl = normalizeCrawlerUrl(existing?.selfHostedUrl ?? '');
  const nextSelfHostedUrl = normalizeCrawlerUrl(selfHostedUrl ?? '');
  const selfHostedUrlChanged = Boolean(
    previousSelfHostedUrl && nextSelfHostedUrl && previousSelfHostedUrl !== nextSelfHostedUrl
  );

  const selfHostedApiKey =
    provider === 'self-hosted'
      ? input.apiKey?.trim() || (selfHostedUrlChanged ? null : existing?.selfHostedApiKey) || null
      : (existing?.selfHostedApiKey ?? null);
  const cloudApiKey =
    provider === 'cloud'
      ? input.apiKey?.trim() || existing?.cloudApiKey || null
      : (existing?.cloudApiKey ?? null);

  const writes: { key: string; value: string }[] = [
    { key: PROVIDER_KEY, value: provider },
    { key: URL_KEY, value: selfHostedUrl ?? '' },
  ];

  if (input.apiKey?.trim()) {
    writes.push({
      key: provider === 'cloud' ? CLOUD_SECRET_KEY : SELF_HOSTED_SECRET_KEY,
      value: JSON.stringify(encryptSecret(input.apiKey.trim())),
    });
  } else if (provider === 'self-hosted' && selfHostedUrlChanged) {
    // A token belongs to one server. Do not send the old server's token to a
    // new URL; clear it and let the owner enter the new token.
    writes.push({ key: SELF_HOSTED_SECRET_KEY, value: '' });
  }

  await prisma.$transaction(
    writes.map((write) =>
      prisma.instanceSetting.upsert({
        where: { key: write.key },
        create: write,
        update: { value: write.value },
      })
    )
  );

  return { provider, selfHostedUrl, selfHostedApiKey, cloudApiKey };
}

/** Decrypt a stored secret, treating a rotated key as "not set". */
function readSecret(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as { encrypted: string; iv: string; authTag: string };
    return decryptSecret(parsed.encrypted, parsed.iv, parsed.authTag);
  } catch {
    return null;
  }
}
