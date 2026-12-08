import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import type { LookupProduct, LookupResponse, LookupWebResult } from '@/lib/products/lookup-types';
import { getProviderManager } from '@/lib/providers';
import type { BraveSearchProvider } from '@/lib/providers/search/brave';
import type { SerpApiProvider } from '@/lib/providers/serpapi';
import type { SearchProvider } from '@/lib/providers/types';
import {
  applySearchOSLocale,
  getSearchOSEndpoint,
  isSearchOSConfigured,
  parseSearchOSSearchData,
} from '@/lib/searchos';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/products/lookup?q=<query>
 *
 * 1. SerpAPI Google Shopping is the primary query, returning the catalogue
 *    matches and the product ids used by /api/products/detail.
 * 2. SearchOS (or Brave) web discovery runs only when Google Shopping returns
 *    no products, so a normal search never waits on results it will discard.
 *
 * The browser never sees the SearchOS gateway URL/key or the SerpAPI key.
 */

const MAX_PRODUCTS = 12;
const MAX_WEB_RESULTS = 12;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (query.length < 2 || query.length > 120) {
    return NextResponse.json(
      { success: false, error: 'Enter a product search between 2 and 120 characters.' },
      { status: 400 }
    );
  }

  const rate = checkRateLimit(`lookup:${user.id}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: 'Too many lookups. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const started = Date.now();
  const providers = getProviderManager();
  let searchProviders: SearchProvider[] = [];
  try {
    searchProviders = await providers.getSearchProviders(user.id);
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: 'no_search_provider',
        error: 'Could not load the configured search providers.',
      },
      { status: 502 }
    );
  }

  const serpapi = searchProviders.find((provider) => provider.id === 'serpapi') as
    SerpApiProvider | undefined;

  let products: LookupProduct[] = [];
  let productsError: string | null = null;
  if (serpapi) {
    try {
      const rows = await serpapi.searchProducts(query, { maxResults: MAX_PRODUCTS });
      products = rows.slice(0, MAX_PRODUCTS).filter((row) => row.title.length > 0);
    } catch (error) {
      console.warn(
        '[products/lookup] SerpAPI search failed:',
        error instanceof Error ? error.message : 'unknown error'
      );
      productsError = 'SerpAPI could not complete that product search. Try again shortly.';
    }
  }

  // Google Shopping is the primary source. Only spend a SearchOS/Brave request
  // when it produced no products; otherwise the web results would be discarded.
  const web: { results: LookupWebResult[]; providers: string[]; error?: string } =
    products.length === 0
      ? await searchWeb(user.id, query, searchProviders)
      : { results: [], providers: [] };

  if (products.length === 0 && web.results.length === 0) {
    const message =
      productsError ??
      web.error ??
      (serpapi
        ? 'No matching products were found. Try a more specific model name.'
        : 'Connect SerpAPI in Settings → Providers to pull product data and prices.');
    return NextResponse.json(
      {
        success: false,
        code: serpapi ? 'no_results' : 'serpapi_required',
        error: message,
        query,
        products: [],
        webResults: [],
        providers: [],
        total: 0,
        tookMs: Date.now() - started,
        serpapiConfigured: Boolean(serpapi),
        searchosConfigured: isSearchOSConfigured(),
      } satisfies LookupResponse,
      { status: serpapi ? 200 : 503, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const providerNames = [...web.providers, ...(serpapi ? ['serpapi'] : [])];

  return NextResponse.json(
    {
      success: true,
      query,
      products,
      webResults: web.results,
      providers: [...new Set(providerNames)],
      total: products.length + web.results.length,
      tookMs: Date.now() - started,
      serpapiConfigured: Boolean(serpapi),
      searchosConfigured: isSearchOSConfigured(),
      ...(productsError ? { warning: productsError } : {}),
    } satisfies LookupResponse,
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

/**
 * Web discovery through SearchOS. When SearchOS is not configured, Brave (or
 * another configured search provider) supplies the same read-only page list.
 */
async function searchWeb(
  userId: string,
  query: string,
  searchProviders: SearchProvider[]
): Promise<{ results: LookupWebResult[]; providers: string[]; error?: string }> {
  if (isSearchOSConfigured()) {
    const endpoint = getSearchOSEndpoint('/v1/search');
    if (endpoint) {
      try {
        const target = new URL(endpoint);
        target.searchParams.set('q', query);
        target.searchParams.set('sources', 'web');
        target.searchParams.set('num_results', String(MAX_WEB_RESULTS));
        applySearchOSLocale(target.searchParams);

        const headers: Record<string, string> = { Accept: 'application/json' };
        const apiKey = process.env.SEARCHOS_API_KEY?.trim();
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

        const response = await fetch(target, {
          headers,
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) {
          return {
            results: [],
            providers: [],
            error: 'SearchOS could not complete that search. SerpAPI results are still shown.',
          };
        }

        const payload = (await response.json().catch(() => null)) as unknown;
        const data = parseSearchOSSearchData(payload, query);
        return {
          results: data.results.slice(0, MAX_WEB_RESULTS).map((result) => ({
            title: result.title,
            url: result.url,
            domain: result.domain,
            snippet: result.snippet,
            score: result.score,
          })),
          providers: ['searchos', ...data.providers],
        };
      } catch {
        return {
          results: [],
          providers: [],
          error: 'Could not reach SearchOS. SerpAPI results are still shown.',
        };
      }
    }
  }

  const provider = searchProviders.find(
    (entry): entry is BraveSearchProvider => entry.id === 'brave'
  );
  if (!provider) return { results: [], providers: [] };

  try {
    const rows = await provider.webSearch(query, { count: MAX_WEB_RESULTS }).then((results) =>
      results.map((result) => ({
        title: result.title,
        url: result.url,
        domain: domainOf(result.url),
        snippet: result.description || null,
        score: null as number | null,
      }))
    );

    return {
      results: rows.filter((row) => /^https?:\/\//i.test(row.url)).slice(0, MAX_WEB_RESULTS),
      providers: [provider.id],
    };
  } catch {
    return {
      results: [],
      providers: [],
      error: 'Web discovery could not complete that search. SerpAPI results are still shown.',
    };
  }
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
