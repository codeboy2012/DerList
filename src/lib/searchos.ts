/**
 * SearchOS gateway integration.
 *
 * The Add Products → SearchOS tab uses SearchOS-UI's web-search flow
 * (https://github.com/Mr-DS-ML-85/SearchOS-UI) through DerList's own server
 * route. The gateway key stays on the server; the browser only receives the
 * read-only result data it needs to review and add a product.
 */

/** US English locale for every SearchOS search (the app prices and copy are US). */
export const SEARCHOS_SEARCH_LOCALE = { language: 'en', country: 'us' } as const;

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const MAX_TITLE_LENGTH = 300;
const MAX_SNIPPET_LENGTH = 800;
const MAX_URL_LENGTH = 4096;
const MAX_DOMAIN_LENGTH = 120;
const MAX_RESULTS = 20;

export interface SearchOSResult {
  title: string;
  url: string;
  domain: string;
  snippet: string | null;
  score: number | null;
}

export interface SearchOSSearchData {
  query: string;
  results: SearchOSResult[];
  total: number | null;
  tookMs: number | null;
  hasMore: boolean;
  nextCursor: string | null;
  providers: string[];
}

/** The configured gateway origin, without trailing slashes. */
export function getSearchOSGatewayUrl(): string | null {
  const raw = process.env.SEARCHOS_URL?.trim();
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol) || parsed.search || parsed.hash) return null;
    return raw.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function isSearchOSConfigured(): boolean {
  return getSearchOSGatewayUrl() !== null;
}

/**
 * SearchOS has no device-location parameter (only country), so the US locale is
 * the closest localization it can take. The Ohio location is applied to the
 * SerpAPI Google Shopping requests that supply the product results.
 */
export function applySearchOSLocale(params: URLSearchParams): void {
  params.set('language', SEARCHOS_SEARCH_LOCALE.language);
  params.set('country', SEARCHOS_SEARCH_LOCALE.country);
}

/** A gateway endpoint such as /v1/search, or null when unconfigured. */
export function getSearchOSEndpoint(path: string): string | null {
  const base = getSearchOSGatewayUrl();
  if (!base) return null;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function cleanDomain(value: string): string | null {
  const domain = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');
  if (!domain || domain.length > MAX_DOMAIN_LENGTH) return null;
  if (!/^[a-z0-9.-]+$/.test(domain)) return null;
  return domain;
}

/** Keep only safe, product-looking result URLs and compact display text. */
export function normalizeSearchOSResult(value: unknown): SearchOSResult | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;

  const title = typeof record.title === 'string' ? record.title.trim() : '';
  const rawUrl = typeof record.url === 'string' ? record.url.trim() : '';
  if (!title || !rawUrl || rawUrl.length > MAX_URL_LENGTH) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null;
  // Never carry embedded credentials into a product URL.
  if (parsed.username || parsed.password) return null;

  const domain =
    (typeof record.domain === 'string' ? cleanDomain(record.domain) : null) ??
    cleanDomain(parsed.hostname) ??
    parsed.hostname;

  const snippet =
    typeof record.snippet === 'string' && record.snippet.trim()
      ? record.snippet.trim().slice(0, MAX_SNIPPET_LENGTH)
      : null;

  const score =
    typeof record.score === 'number' && Number.isFinite(record.score) ? record.score : null;

  return {
    title: title.slice(0, MAX_TITLE_LENGTH),
    url: parsed.toString(),
    domain: domain.slice(0, MAX_DOMAIN_LENGTH),
    snippet,
    score,
  };
}

export function parseSearchOSResults(value: unknown): SearchOSResult[] {
  if (!Array.isArray(value)) return [];

  const results: SearchOSResult[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const result = normalizeSearchOSResult(entry);
    if (!result || seen.has(result.url)) continue;
    seen.add(result.url);
    results.push(result);
    if (results.length >= MAX_RESULTS) break;
  }
  return results;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function parseSearchOSSearchData(value: unknown, fallbackQuery: string): SearchOSSearchData {
  const data = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

  const providers = Array.isArray(data.providers)
    ? [
        ...new Set(
          data.providers.filter((provider): provider is string => typeof provider === 'string')
        ),
      ]
        .map((provider) => provider.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  return {
    query:
      typeof data.query === 'string' && data.query.trim()
        ? data.query.trim().slice(0, 200)
        : fallbackQuery,
    results: parseSearchOSResults(data.results),
    total: numberOrNull(data.total),
    tookMs: numberOrNull(data.took_ms),
    hasMore: data.has_more === true,
    nextCursor:
      typeof data.next_cursor === 'string' && data.next_cursor.trim()
        ? data.next_cursor.trim().slice(0, 200)
        : null,
    providers,
  };
}

export function parseSearchOSSuggestions(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : value &&
        typeof value === 'object' &&
        Array.isArray((value as { suggestions?: unknown }).suggestions)
      ? (value as { suggestions: unknown[] }).suggestions
      : [];

  const suggestions: string[] = [];
  for (const entry of raw) {
    const text =
      typeof entry === 'string'
        ? entry
        : entry &&
            typeof entry === 'object' &&
            typeof (entry as { text?: unknown }).text === 'string'
          ? (entry as { text: string }).text
          : '';
    const cleaned = text.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (cleaned.length < 2 || suggestions.includes(cleaned)) continue;
    suggestions.push(cleaned);
    if (suggestions.length >= 6) break;
  }
  return suggestions;
}
