import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import type { LookupProduct, LookupResponse, LookupWebResult } from '@/lib/products/lookup-types';
import { getProviderManager } from '@/lib/providers';
import type { BraveSearchProvider } from '@/lib/providers/search/brave';
import type { SerpApiProvider } from '@/lib/providers/serpapi';
import type { SearchProvider } from '@/lib/providers/types';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/products/lookup?q=<query>
 *
 * 1. SerpAPI Google Shopping is the primary query, returning the catalogue
 *    matches and the product ids used by /api/products/detail.
 * 2. Brave web discovery runs only when Google Shopping returns no products,
 *    so a normal search never waits on results it will discard.
 *
 * The browser never sees the SerpAPI or Brave keys.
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

  // Google Shopping is the primary source. Only spend a Brave request when it
  // produced no products; otherwise the web results would be discarded.
  const web: { results: LookupWebResult[]; providers: string[]; error?: string } =
    products.length === 0
      ? await searchWeb(query, searchProviders)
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
      ...(productsError ? { warning: productsError } : {}),
    } satisfies LookupResponse,
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

/**
 * Web discovery through Brave. Other search providers remain available for
 * catalogue data, but only Brave supplies the read-only page list here.
 */
async function searchWeb(
  query: string,
  searchProviders: SearchProvider[]
): Promise<{ results: LookupWebResult[]; providers: string[]; error?: string }> {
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
