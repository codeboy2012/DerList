import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getProviderManager } from '@/lib/providers';
import type { BraveSearchProvider } from '@/lib/providers/search/brave';
import { getSearchOSEndpoint, isSearchOSConfigured, parseSearchOSSearchData } from '@/lib/searchos';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/searchos/search?q=<query>
 *
 * SearchOS-UI's web search, proxied server-side. The browser never sees the
 * SearchOS gateway URL or API key. Only read-only search parameters are
 * forwarded, and every result is normalized before it reaches the client.
 */

const ALLOWED_TIME_RANGES = new Set(['day', 'week', 'month', 'year']);
const MAX_DOMAINS = 5;

function cleanDomains(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((domain) =>
      domain
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
    )
    .filter((domain) => /^[a-z0-9.-]+$/.test(domain) && domain.length <= 120)
    .slice(0, MAX_DOMAINS);
}

const NOT_CONFIGURED =
  'No web search provider is connected. Add Brave Search (recommended) in Settings → Providers, or set SEARCHOS_URL and restart DerList.';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const searchParams = new URL(request.url).searchParams;
  const query = searchParams.get('q')?.trim() ?? '';
  if (query.length < 2 || query.length > 200) {
    return NextResponse.json(
      { success: false, error: 'Enter a product search between 2 and 200 characters.' },
      { status: 400 }
    );
  }

  const rate = checkRateLimit(`searchos:search:${user.id}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: 'Too many SearchOS searches. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  if (!isSearchOSConfigured()) {
    return searchWithProvider(user.id, query);
  }

  const endpoint = getSearchOSEndpoint('/v1/search');
  if (!endpoint) {
    return NextResponse.json(
      { success: false, code: 'not_configured', error: NOT_CONFIGURED },
      { status: 503 }
    );
  }

  let target: URL;
  try {
    target = new URL(endpoint);
  } catch {
    return NextResponse.json(
      { success: false, code: 'not_configured', error: NOT_CONFIGURED },
      { status: 503 }
    );
  }

  target.searchParams.set('q', query);
  target.searchParams.set('sources', 'web');
  target.searchParams.set('num_results', '12');

  const timeRange = searchParams.get('time') ?? '';
  if (ALLOWED_TIME_RANGES.has(timeRange)) {
    target.searchParams.set('time_range', timeRange);
  }

  const cursor = searchParams.get('cursor')?.trim() ?? '';
  if (cursor && cursor.length <= 200) {
    target.searchParams.set('cursor', cursor);
  }

  for (const domain of cleanDomains(searchParams.get('domains'))) {
    target.searchParams.append('domains', domain);
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  const apiKey = process.env.SEARCHOS_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  try {
    const response = await fetch(target, {
      headers,
      signal: AbortSignal.timeout(20_000),
    });

    const payload = (await response.json().catch(() => null)) as unknown;

    if (!response.ok) {
      const message =
        response.status === 401
          ? 'SearchOS rejected the API key. Check SEARCHOS_API_KEY and try again.'
          : response.status === 429
            ? 'SearchOS is rate-limited right now. Try again shortly.'
            : 'SearchOS could not complete that search. Try again shortly.';
      return NextResponse.json(
        { success: false, code: 'gateway_error', error: message },
        { status: response.status === 429 ? 429 : 502 }
      );
    }

    const data = parseSearchOSSearchData(payload, query);
    return NextResponse.json(
      { success: true, ...data },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: 'gateway_unreachable',
        error:
          'Could not reach SearchOS. Check that the SearchOS gateway is running and SEARCHOS_URL points at it.',
      },
      { status: 502 }
    );
  }
}

/**
 * Brave (or another configured shopping provider) is the default web-search
 * backend when no SearchOS gateway is connected. Brave is preferred by
 * ProviderManager, so this is the normal path on a Brave-only install.
 */
async function searchWithProvider(userId: string, query: string) {
  const manager = getProviderManager();
  let provider: Awaited<ReturnType<typeof manager.getSearchProvider>>;
  try {
    provider = await manager.getSearchProvider(userId);
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: 'provider_error',
        error: 'Could not load the configured web search provider.',
      },
      { status: 502 }
    );
  }

  if (!provider) {
    return NextResponse.json(
      { success: false, code: 'not_configured', error: NOT_CONFIGURED },
      { status: 503 }
    );
  }

  const started = Date.now();
  try {
    const rows =
      provider.id === 'brave'
        ? await (provider as BraveSearchProvider).webSearch(query, { count: 12 }).then((results) =>
            results.map((result) => ({
              title: result.title,
              url: result.url,
              domain: domainOf(result.url),
              snippet: result.description || null,
              score: null as number | null,
            }))
          )
        : (await provider.search(query, { maxResults: 12 })).map((result) => ({
            title: result.title,
            url: result.url,
            domain: domainOf(result.url),
            snippet: result.snippet,
            score: null as number | null,
          }));

    return NextResponse.json(
      {
        success: true,
        query,
        results: rows,
        total: rows.length,
        tookMs: Date.now() - started,
        hasMore: false,
        nextCursor: null,
        providers: [provider.id],
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        code: 'provider_error',
        error:
          error instanceof Error
            ? `Web search failed: ${error.message}`
            : 'Web search could not complete that search.',
      },
      { status: 502 }
    );
  }
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
