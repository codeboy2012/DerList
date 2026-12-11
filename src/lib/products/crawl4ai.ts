/**
 * Crawl4AI page fetcher.
 *
 * Crawl4AI is the preferred crawler for product-page fetches (imports and
 * price sync).
 *
 * Two deployments are supported:
 * - Self-hosted Crawl4AI server: POST {CRAWL4AI_URL}/crawl
 * - Crawl4AI Cloud: POST https://api.crawl4ai.com/tools/scrape
 *
 * CRAWL4AI_URL is operator configuration, never user input. The requested URL
 * and the final URL are checked before they are returned. The bundled crawler
 * also blocks private hosts and non-public addresses on every browser request.
 */

import { assertPublicHost, assertSafeUrl } from '@/lib/security/safe-fetch';
import { loadCrawlerSettings, resolveCrawlerConnection } from './crawl4ai-settings';

const DEFAULT_TIMEOUT_MS = 45_000;
const HEALTH_TIMEOUT_MS = 5_000;
const MAX_HTML_SIZE = 5 * 1024 * 1024; // 5 MB max page

export type Crawl4AIMode = 'self-hosted' | 'cloud';

export interface Crawl4AIConfig {
  baseUrl: string;
  apiKey?: string;
  timeoutMs: number;
  mode: Crawl4AIMode;
}

export interface Crawl4AIResult {
  html: string;
  finalUrl: string;
  status: number;
}

export interface Crawl4AIHealthStatus {
  configured: boolean;
  mode: Crawl4AIMode | null;
  reachable: boolean;
  latencyMs: number;
  message: string;
}

interface Crawl4AIRequestResult {
  success?: unknown;
  url?: unknown;
  redirected_url?: unknown;
  status_code?: unknown;
  html?: unknown;
}

/**
 * Read the configured crawler. The instance setting (Settings → Providers)
 * wins; without one, the CRAWL4AI_* environment variables are used. Returns
 * null when no crawler is configured, so callers keep the direct-fetch path.
 */
export async function getCrawl4AIConfig(): Promise<Crawl4AIConfig | null> {
  const stored = await loadCrawlerSettings().catch(() => null);

  if (stored) {
    // An incomplete setting disables crawling until the owner fixes it;
    // falling back to env here would hide the mistake.
    const connection = resolveCrawlerConnection(stored);
    if (!connection) return null;

    return { ...connection, timeoutMs: getConfiguredTimeout() };
  }

  return getEnvCrawl4AIConfig();
}

/** Per-page timeout shared by both deployments. */
function getConfiguredTimeout(): number {
  const timeout = Number.parseInt(process.env.CRAWL4AI_TIMEOUT_MS ?? '', 10);
  return Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS;
}

/** Legacy/env configuration. */
function getEnvCrawl4AIConfig(): Crawl4AIConfig | null {
  const configuredUrl = process.env.CRAWL4AI_URL?.trim();
  if (!configuredUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(configuredUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const apiKey =
    process.env.CRAWL4AI_API_KEY?.trim() || process.env.CRAWL4AI_API_TOKEN?.trim() || undefined;
  const isCloud =
    parsed.hostname === 'api.crawl4ai.com' || parsed.hostname.endsWith('.crawl4ai.com');

  return {
    baseUrl: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, ''),
    apiKey,
    timeoutMs: getConfiguredTimeout(),
    mode: isCloud ? 'cloud' : 'self-hosted',
  };
}

/**
 * Probe the configured crawler for the settings status card.
 *
 * Uses Crawl4AI's public `GET /health` endpoint, which both the self-hosted
 * server and Crawl4AI Cloud answer without a key. The result never includes the
 * API key or the configured URL.
 */
export async function checkCrawl4AIHealth(): Promise<Crawl4AIHealthStatus> {
  const config = await getCrawl4AIConfig();

  if (!config) {
    return {
      configured: false,
      mode: null,
      reachable: false,
      latencyMs: 0,
      message: 'Crawl4AI is not configured.',
    };
  }

  const startedAt = Date.now();
  const timeoutMs = Math.min(config.timeoutMs, HEALTH_TIMEOUT_MS);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${config.baseUrl}/health`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      cache: 'no-store',
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      return {
        configured: true,
        mode: config.mode,
        reachable: false,
        latencyMs,
        message:
          response.status === 401 || response.status === 403
            ? 'Crawl4AI rejected the API key.'
            : `Crawl4AI answered with HTTP ${response.status}.`,
      };
    }

    return {
      configured: true,
      mode: config.mode,
      reachable: true,
      latencyMs,
      message:
        config.mode === 'cloud'
          ? 'Crawl4AI Cloud answered the health check.'
          : 'The Crawl4AI server answered the health check.',
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const timedOut = error instanceof Error && error.name === 'AbortError';

    return {
      configured: true,
      mode: config.mode,
      reachable: false,
      latencyMs,
      message: timedOut
        ? 'Crawl4AI did not answer the health check in time.'
        : 'Could not reach Crawl4AI.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fetch a page through Crawl4AI. Throws when the crawler is unavailable, the
 * target URL is unsafe, the page is too large, or Crawl4AI reports a failure.
 */
export async function fetchWithCrawl4AI(
  rawUrl: string,
  config: Crawl4AIConfig
): Promise<Crawl4AIResult> {
  const target = assertSafeUrl(rawUrl);
  await assertPublicHost(target);

  const isCloud = config.mode === 'cloud';
  const endpoint = isCloud ? `${config.baseUrl}/tools/scrape` : `${config.baseUrl}/crawl`;
  const body = isCloud
    ? { url: target.toString(), format: 'both' }
    : {
        urls: [target.toString()],
        // Stock Crawl4AI 0.9.x expects CrawlerRunConfig fields directly, not
        // a {type, params} wrapper. The bundled server ignores this field.
        crawler_config: { cache_mode: 'bypass', stream: false },
      };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Crawl4AI request failed (${response.status}).`);
    }

    const payload: unknown = await response.json();
    const result = isCloud
      ? parseCloudResponse(payload, target.toString())
      : parseSelfHostedResponse(payload, target.toString());

    // The crawler follows redirects in its own browser. Validate the final URL
    // as well, so a public URL cannot return a private page's HTML.
    const finalUrl = assertSafeUrl(result.finalUrl);
    await assertPublicHost(finalUrl);

    return result;
  } finally {
    clearTimeout(timeout);
  }
}

function parseSelfHostedResponse(payload: unknown, fallbackUrl: string): Crawl4AIResult {
  const root = asRecord(payload);
  const results = root?.results;

  if (root?.success === false || !Array.isArray(results) || results.length === 0) {
    throw new Error('Crawl4AI returned no page result.');
  }

  const result = asRecord(results[0]) as Crawl4AIRequestResult | null;
  if (!result || result.success === false) {
    throw new Error('Crawl4AI could not read the page.');
  }

  const html = asString(result.html);
  if (!html) {
    throw new Error('Crawl4AI returned no page HTML.');
  }
  assertHtmlSize(html);

  return {
    html,
    finalUrl: asString(result.redirected_url) ?? asString(result.url) ?? fallbackUrl,
    status: asNumber(result.status_code) ?? 200,
  };
}

function parseCloudResponse(payload: unknown, fallbackUrl: string): Crawl4AIResult {
  const root = asRecord(payload);
  const data = asRecord(root?.data) ?? root;

  if (!data || data.ok === false) {
    throw new Error('Crawl4AI could not read the page.');
  }

  const html = asString(data.html);
  if (!html) {
    throw new Error('Crawl4AI returned no page HTML.');
  }
  assertHtmlSize(html);

  return {
    html,
    finalUrl: asString(data.final_url) ?? asString(data.url) ?? fallbackUrl,
    status: asNumber(data.status_code) ?? 200,
  };
}

function assertHtmlSize(html: string): void {
  if (html.length > MAX_HTML_SIZE) {
    throw new Error('Crawl4AI response is too large.');
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
