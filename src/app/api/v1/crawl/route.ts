/**
 * Public Crawl4AI endpoint.
 *
 * A personal API token authenticates the account. The shared Crawl4AI crawler
 * reads one public product page, and the normal extraction pipeline returns the
 * product fields plus the page HTML. Each account gets 5,000 requests per UTC
 * day; the shared crawler also has a 50,000-request daily safety cap across
 * all accounts. Both counters are stored in PostgreSQL.
 *
 * Crawl4AI reads a URL. It does not search by product name.
 */

import { after } from 'next/server';
import { crawlAlertThresholds, notifyCrawlUsageThresholds } from '@/lib/api/crawl-alerts';
import {
  consumeCrawlQuota,
  getCrawlQuota,
  type CrawlQuota,
  type CrawlQuotaDecision,
} from '@/lib/api/crawl-quota';
import { apiJson, authenticateApiRequest, unauthorizedResponse } from '@/lib/api/tokens';
import { decodeHtmlEntitiesOnce } from '@/lib/html/text';
import { fetchWithCrawl4AI, getCrawl4AIConfig } from '@/lib/products/crawl4ai';
import { runExtractionPipeline } from '@/lib/products/engine';
import { extractDomain, getRetailerName, normalizeUrl } from '@/lib/products/normalize';
import { assertPublicHost, assertSafeUrl, UnsafeUrlError } from '@/lib/security/safe-fetch';

export const dynamic = 'force-dynamic';

const MAX_URL_LENGTH = 2048;

interface CrawlInput {
  url: string;
  includeHtml: boolean;
}

function quotaHeaders(quota: CrawlQuota): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(quota.limit),
    'X-RateLimit-Remaining': String(quota.remaining),
    'X-RateLimit-Reset': String(Math.floor(quota.resetAt.getTime() / 1000)),
  };
}

function instanceQuotaHeaders(quota: CrawlQuota): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(quota.instanceLimit),
    'X-RateLimit-Remaining': String(quota.instanceRemaining),
    'X-RateLimit-Reset': String(Math.floor(quota.resetAt.getTime() / 1000)),
  };
}

function instancePayload(quota: CrawlQuota) {
  return {
    limit: quota.instanceLimit,
    used: quota.instanceUsed,
    remaining: quota.instanceRemaining,
    resetAt: quota.resetAt.toISOString(),
  };
}

function quotaPayload(quota: CrawlQuota) {
  return {
    limit: quota.limit,
    used: quota.used,
    remaining: quota.remaining,
    resetAt: quota.resetAt.toISOString(),
    instance: instancePayload(quota),
  };
}

function retryAfterSeconds(quota: CrawlQuota): string {
  return String(Math.max(1, Math.ceil((quota.resetAt.getTime() - Date.now()) / 1000)));
}

async function readInput(request: Request): Promise<CrawlInput | null> {
  if (request.method === 'GET') {
    const params = new URL(request.url).searchParams;
    const url = params.get('url')?.trim() ?? '';
    if (!url) return null;
    const html = params.get('html');
    return { url, includeHtml: html !== '0' && html !== 'false' };
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }

  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (!url) return null;

  return { url, includeHtml: body.includeHtml !== false };
}

async function crawl(userId: string, input: CrawlInput): Promise<Response> {
  if (input.url.length > MAX_URL_LENGTH) {
    return apiJson({ error: 'The URL is too long.' }, 400);
  }

  let target: URL;
  try {
    target = assertSafeUrl(input.url);
  } catch (error) {
    return apiJson(
      { error: error instanceof Error ? error.message : 'Enter a public http(s) URL.' },
      400
    );
  }

  // Resolve the host before spending a request. A hostname can pass the
  // structural check and still point at a private address.
  try {
    await assertPublicHost(target);
  } catch (error) {
    return apiJson(
      {
        error:
          error instanceof Error ? error.message : 'URL points to a private or internal address.',
      },
      400
    );
  }

  const config = await getCrawl4AIConfig();
  if (!config) {
    return apiJson(
      { error: 'Crawl4AI is not configured on this instance. Ask the owner to set it up.' },
      503
    );
  }

  let quota: CrawlQuotaDecision;
  try {
    quota = await consumeCrawlQuota(userId);
  } catch (error) {
    console.warn(
      '[api/v1/crawl] quota check failed:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return apiJson({ error: 'Usage tracking is unavailable. Try again shortly.' }, 503);
  }

  // A threshold is checked at or above its value, so a restart or a failed
  // delivery recovers on the next request. A blocked request still carries the
  // reached 100% signal. The alert row makes this idempotent.
  const alertThresholds = crawlAlertThresholds(quota.instanceUsed);
  if (alertThresholds.length > 0) {
    after(() => notifyCrawlUsageThresholds(alertThresholds, quota.instanceUsed, quota.resetAt));
  }

  if (!quota.allowed) {
    const instanceBlocked = quota.blockedBy === 'instance';
    return apiJson(
      {
        error: instanceBlocked
          ? 'The shared Crawl4AI crawler reached its daily safety cap. It resets at 00:00 UTC.'
          : 'Daily Crawl4AI limit reached. It resets at 00:00 UTC.',
        usage: quotaPayload(quota),
      },
      429,
      {
        ...(instanceBlocked ? instanceQuotaHeaders(quota) : quotaHeaders(quota)),
        'Retry-After': retryAfterSeconds(quota),
      }
    );
  }

  try {
    const page = await fetchWithCrawl4AI(target.toString(), config);
    const normalized = normalizeUrl(page.finalUrl) ?? page.finalUrl;
    const domain = extractDomain(normalized);
    const extraction = await runExtractionPipeline({
      html: page.html,
      url: normalized,
      domain,
    });

    return apiJson(
      {
        success: true,
        data: {
          url: target.toString(),
          finalUrl: page.finalUrl,
          status: page.status,
          title: extraction.title,
          description:
            extraction.description === null ? null : decodeHtmlEntitiesOnce(extraction.description),
          price: extraction.price,
          currency: extraction.currency,
          image: extraction.image === null ? null : decodeHtmlEntitiesOnce(extraction.image),
          gallery: extraction.gallery,
          brand: extraction.brand,
          sku: extraction.sku,
          mpn: extraction.mpn,
          gtin: extraction.gtin,
          inStock: extraction.inStock,
          availability: extraction.availability,
          retailer: extraction.retailer ?? getRetailerName(domain),
          confidence: extraction.confidence,
          needsReview: extraction.needsReview,
          ...(input.includeHtml ? { html: page.html } : {}),
        },
        usage: quotaPayload(quota),
      },
      200,
      quotaHeaders(quota)
    );
  } catch (error) {
    if (error instanceof UnsafeUrlError) {
      return apiJson(
        {
          success: false,
          error: error.message,
          usage: quotaPayload(quota),
        },
        400,
        quotaHeaders(quota)
      );
    }

    console.warn(
      '[api/v1/crawl] Crawl4AI failed:',
      error instanceof Error ? error.message : 'unknown error'
    );
    // Caddy replaces a 5xx body with its own error page. A 422 keeps the
    // API's JSON error visible to the caller.
    return apiJson(
      {
        success: false,
        error: 'Crawl4AI could not read this page. Try another URL or try again shortly.',
        usage: quotaPayload(quota),
      },
      422,
      quotaHeaders(quota)
    );
  }
}

/** GET /api/v1/crawl?url=... — crawl one page. Without a URL, return today's usage. */
export async function GET(request: Request) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const input = await readInput(request);
  if (!input) {
    let quota: CrawlQuota;
    try {
      quota = await getCrawlQuota(user.id);
    } catch (error) {
      console.warn(
        '[api/v1/crawl] usage read failed:',
        error instanceof Error ? error.message : 'unknown error'
      );
      return apiJson({ error: 'Usage tracking is unavailable. Try again shortly.' }, 503);
    }

    return apiJson(
      {
        data: {
          endpoint: '/api/v1/crawl',
          method: 'POST with {"url":"https://..."} or GET with ?url=...',
          limit: quota.limit,
          used: quota.used,
          remaining: quota.remaining,
          resetAt: quota.resetAt.toISOString(),
          instance: instancePayload(quota),
        },
      },
      200,
      quotaHeaders(quota)
    );
  }

  return crawl(user.id, input);
}

/** POST /api/v1/crawl — crawl one page with a personal API token. */
export async function POST(request: Request) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const input = await readInput(request);
  if (!input) {
    return apiJson({ error: 'Send a JSON body with a public product URL in "url".' }, 400);
  }

  return crawl(user.id, input);
}
