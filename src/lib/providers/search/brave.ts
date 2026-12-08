/**
 * Brave Search Provider
 *
 * Full integration with the Brave Search API for product research:
 *
 * - Web Search
 * - Image Search
 * - News Search
 * - Local POIs
 * - POI descriptions
 * - Rich Search
 * - Suggestions
 * - Spell check
 * - Admin usage reporting
 *
 * Brave is a SEARCH provider. Every endpoint uses the same subscription token
 * and the same timeout/error handling so failures are easy to diagnose in
 * Settings → Providers.
 */

import type { SearchOptions, SearchProvider, SearchResult } from '../types';

const BRAVE_BASE_URL = 'https://api.search.brave.com/res/v1';
const BRAVE_ADMIN_BASE_URL = 'https://api.search.brave.com/admin/v1';
const DEFAULT_TIMEOUT_MS = 25_000;

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type BraveSafeSearch = 'off' | 'moderate' | 'strict';
export type BraveBucketWidth = '1h' | '1d' | '1mo';

export interface BraveConfig {
  apiKey: string;
  /** Admin key (bsk_admin_…) used only by the Usage endpoint. */
  adminKey?: string;
  maxResults?: number;
  maxImages?: number;
  enableImages?: boolean;
  country?: string;
  searchLang?: string;
  safesearch?: BraveSafeSearch;
}

export interface BraveWebSearchOptions {
  count?: number;
  offset?: number;
  country?: string;
  searchLang?: string;
  freshness?: string;
  resultFilter?: string | string[];
  extraSnippets?: boolean;
  enableRichCallback?: boolean;
  includeFetchMetadata?: boolean;
  safesearch?: BraveSafeSearch;
  spellcheck?: boolean;
  operators?: boolean;
  operatorsFallback?: boolean;
  goggles?: string | string[];
}

export interface BraveImageSearchOptions {
  count?: number;
  country?: string;
  searchLang?: string;
  safesearch?: BraveSafeSearch;
  spellcheck?: boolean;
}

export interface BraveNewsSearchOptions {
  count?: number;
  country?: string;
  searchLang?: string;
  freshness?: string;
}

export interface BraveUsageOptions {
  startingAt: string;
  endingAt?: string;
  bucketWidth?: BraveBucketWidth;
  groupBy?: string | string[];
  apiKeyIds?: string | string[];
  endpoints?: string | string[];
  planIds?: string | string[];
  limit?: number;
  page?: string;
}

export interface BraveWebResult {
  title: string;
  url: string;
  description: string;
  age?: string;
  pageAge?: string;
  source?: string;
  language?: string;
  extraSnippets?: string[];
  thumbnail?: string;
}

export interface BraveImageResult {
  url: string;
  thumbnail: string;
  title: string;
  source: string;
  width: number;
  height: number;
  pageUrl?: string;
}

export interface BraveNewsResult {
  title: string;
  url: string;
  description: string;
  source: string;
  age: string;
}

export interface BraveRichResult {
  title: string;
  description: string;
  url?: string;
  type: string;
  subtype: string;
  data: Record<string, unknown>;
}

export interface BraveRichHint {
  callbackKey: string;
  vertical?: string;
}

export interface BraveWebSearchResponse {
  query: string;
  results: BraveWebResult[];
  richHint: BraveRichHint | null;
  locationIds: string[];
}

export interface BraveSuggestion {
  query: string;
  type: string;
  title?: string;
  description?: string;
  img?: string;
}

export interface BraveSpellCheckResult {
  original: string;
  corrected: string | null;
  results: string[];
}

export interface BraveLocalPoi {
  id: string;
  title: string;
  url: string;
  description: string;
  address: string | null;
  phone: string | null;
  priceRange: string | null;
  rating: number | null;
  reviewCount: number | null;
  categories: string[];
  thumbnail: string | null;
  coordinates: [number, number] | null;
  providerUrl: string | null;
  distance: { value: number; units: string } | null;
  openingHours: string[] | null;
}

export interface BraveUsageResult {
  api_key_id?: string | null;
  endpoint?: string | null;
  plan_id?: string | null;
  requests?: number | null;
  queries?: number | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
}

export interface BraveUsageBucket {
  starting_at?: string;
  ending_at?: string;
  results: BraveUsageResult[];
}

export interface BraveUsageResponse {
  object?: string;
  data: BraveUsageBucket[];
  api_keys: Record<string, unknown>;
  plans: Record<string, unknown>;
  has_more: boolean;
  next_page?: string | null;
  data_refreshed_at?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────────────────────────────────────

export class BraveSearchProvider implements SearchProvider {
  readonly id = 'brave';
  readonly name = 'Brave Search';
  readonly category = 'search' as const;

  private readonly apiKey: string;
  private readonly adminKey: string | null;
  private readonly maxResults: number;
  private readonly maxImages: number;
  private readonly enableImages: boolean;
  private readonly country: string;
  private readonly searchLang: string;
  private readonly safesearch: BraveSafeSearch;

  constructor(config: BraveConfig) {
    this.apiKey = config.apiKey;
    // Settings come from text inputs, so numbers/booleans arrive as strings.
    // Brave rejects count > 20 and non-standard values with a 422.
    this.maxResults = toInt(config.maxResults, 8, 1, 20);
    this.maxImages = toInt(config.maxImages, Math.min(this.maxResults, 10), 1, 50);
    this.enableImages = toBoolean(config.enableImages, true);
    this.adminKey =
      typeof config.adminKey === 'string' && config.adminKey.trim() ? config.adminKey.trim() : null;
    this.country = normalizeCountry(config.country) ?? 'US';
    this.searchLang = normalizeLanguage(config.searchLang) ?? 'en';
    this.safesearch = normalizeSafeSearch(config.safesearch) ?? 'strict';
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  /**
   * SearchProvider implementation.
   *
   * Brave's web results do not include structured pricing, so price/rating
   * fields stay null rather than being guessed. Images are matched by result
   * position when available.
   */
  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    const limit = toInt(options?.maxResults ?? this.maxResults, this.maxResults, 1, 20);

    const [web, images] = await Promise.all([
      this.webSearch(query, { count: limit }),
      this.enableImages
        ? this.imageSearch(query, { count: this.maxImages }).catch(() => [])
        : Promise.resolve([]),
    ]);

    return web.slice(0, limit).map((result, index) => ({
      title: result.title,
      url: result.url,
      price: null,
      currency: 'USD',
      image: images[index]?.url ?? images[0]?.url ?? null,
      retailer: result.source ?? getDomain(result.url) ?? null,
      rating: null,
      reviewCount: null,
      snippet: result.description || null,
      inStock: null,
    }));
  }

  /**
   * Web search via Brave.
   */
  async webSearch(query: string, options?: BraveWebSearchOptions): Promise<BraveWebResult[]> {
    const detailed = await this.webSearchDetailed(query, options);
    return detailed.results;
  }

  /**
   * Web search with the metadata needed by Rich Search and Local POIs:
   * the rich callback key and any location ids in the response.
   */
  async webSearchDetailed(
    query: string,
    options?: BraveWebSearchOptions
  ): Promise<BraveWebSearchResponse> {
    const params = this.webParams(query, options);
    const data = await this.request<Record<string, unknown>>(`/web/search?${params}`);

    const web = asRecord(data.web);
    const rawResults = Array.isArray(web?.results) ? web.results : [];
    const results = rawResults
      .slice(0, toInt(options?.count ?? this.maxResults, this.maxResults, 1, 20))
      .map(normalizeWebResult)
      .filter((result): result is BraveWebResult => result !== null);

    const rich = asRecord(data.rich);
    const hint = asRecord(rich?.hint);
    const callbackKey = stringValue(hint?.callback_key);
    const richHint = callbackKey
      ? { callbackKey, vertical: stringValue(hint?.vertical) || undefined }
      : null;

    return {
      query,
      results,
      richHint,
      locationIds: extractLocationIds(data.locations),
    };
  }

  /**
   * Image search via Brave.
   */
  async imageSearch(query: string, options?: BraveImageSearchOptions): Promise<BraveImageResult[]> {
    const params = new URLSearchParams({
      q: query,
      count: String(toInt(options?.count ?? this.maxImages, this.maxImages, 1, 50)),
      search_lang: normalizeLanguage(options?.searchLang) ?? this.searchLang,
      // Brave's image endpoint accepts only "off" or "strict"; map the
      // provider-wide "moderate" setting to the conservative value.
      safesearch: imageSafeSearch(normalizeSafeSearch(options?.safesearch) ?? this.safesearch),
      spellcheck: String(options?.spellcheck ?? true),
    });
    const country = normalizeCountry(options?.country) ?? this.country;
    if (country) params.set('country', country);

    const data = await this.request<Record<string, unknown>>(`/images/search?${params}`);
    const raw = Array.isArray(data.results) ? data.results : [];

    return raw.slice(0, 50).map((entry) => {
      const r = asRecord(entry) ?? {};
      const properties = asRecord(r.properties);
      const thumbnail = asRecord(r.thumbnail);
      return {
        url: stringValue(r.url) || stringValue(properties?.url),
        thumbnail:
          stringValue(thumbnail?.src) || stringValue(r.url) || stringValue(properties?.url),
        title: stringValue(r.title),
        source: stringValue(r.source),
        width: numberValue(properties?.width) ?? 0,
        height: numberValue(properties?.height) ?? 0,
        pageUrl: stringValue(r.page_url) || undefined,
      };
    });
  }

  /**
   * News search via Brave.
   */
  async newsSearch(query: string, options?: BraveNewsSearchOptions): Promise<BraveNewsResult[]> {
    const params = new URLSearchParams({
      q: query,
      count: String(toInt(options?.count ?? 5, 5, 1, 20)),
      search_lang: normalizeLanguage(options?.searchLang) ?? this.searchLang,
    });
    const country = normalizeCountry(options?.country) ?? this.country;
    if (country) params.set('country', country);
    if (options?.freshness) params.set('freshness', options.freshness);

    const data = await this.request<Record<string, unknown>>(`/news/search?${params}`);
    const raw = Array.isArray(data.results) ? data.results : [];

    return raw.slice(0, 20).map((entry) => {
      const r = asRecord(entry) ?? {};
      const meta = asRecord(r.meta_url);
      return {
        title: stringValue(r.title),
        url: stringValue(r.url),
        description: stringValue(r.description),
        source: stringValue(meta?.hostname),
        age: stringValue(r.age) || stringValue(r.page_age),
      };
    });
  }

  /**
   * Query suggestions.
   */
  async suggestions(
    query: string,
    options?: { count?: number; country?: string; searchLang?: string; rich?: boolean }
  ): Promise<BraveSuggestion[]> {
    const params = new URLSearchParams({
      q: query,
      count: String(toInt(options?.count ?? 6, 6, 1, 20)),
      lang: normalizeLanguage(options?.searchLang) ?? this.searchLang,
    });
    const country = normalizeCountry(options?.country) ?? this.country;
    if (country) params.set('country', country);
    if (options?.rich) params.set('rich', 'true');

    const data = await this.request<Record<string, unknown>>(`/suggest/search?${params}`);
    const raw = Array.isArray(data.results) ? data.results : [];

    return raw
      .slice(0, 20)
      .map((entry) => {
        const r = asRecord(entry) ?? {};
        return {
          query: stringValue(r.query),
          type: stringValue(r.type) || 'query',
          title: stringValue(r.title) || undefined,
          description: stringValue(r.description) || undefined,
          img: stringValue(r.img) || undefined,
        };
      })
      .filter((suggestion) => suggestion.query.length > 0);
  }

  /**
   * Spell-check a query. Brave returns only corrections it is confident about.
   */
  async spellCheck(
    query: string,
    options?: { country?: string; searchLang?: string }
  ): Promise<BraveSpellCheckResult> {
    const params = new URLSearchParams({
      q: query,
      lang: normalizeLanguage(options?.searchLang) ?? this.searchLang,
    });
    const country = normalizeCountry(options?.country) ?? this.country;
    if (country) params.set('country', country);

    const data = await this.request<Record<string, unknown>>(`/spellcheck/search?${params}`);
    const dataQuery = asRecord(data.query);
    const raw = Array.isArray(data.results) ? data.results : [];
    const results = raw
      .map((entry) => stringValue(asRecord(entry)?.query))
      .filter((value): value is string => Boolean(value));

    return {
      original: stringValue(dataQuery?.original) || query,
      corrected: results[0] ?? null,
      results,
    };
  }

  /**
   * Local POIs: details for location ids returned by web search. Ids last 8h.
   */
  async localPois(
    ids: string[],
    options?: { searchLang?: string; uiLang?: string; units?: 'imperial' | 'metric' }
  ): Promise<BraveLocalPoi[]> {
    const cleanIds = ids
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (cleanIds.length === 0) return [];

    const params = new URLSearchParams();
    for (const id of cleanIds) params.append('ids', id);
    if (options?.searchLang) params.set('search_lang', options.searchLang);
    if (options?.uiLang) params.set('ui_lang', options.uiLang);
    if (options?.units) params.set('units', options.units);

    const data = await this.request<Record<string, unknown>>(`/local/pois?${params}`);
    const raw = Array.isArray(data.results) ? data.results : [];

    return raw
      .slice(0, 20)
      .map(normalizeLocalPoi)
      .filter((poi): poi is BraveLocalPoi => poi !== null);
  }

  /**
   * Rich Search: realtime vertical results. The callback key comes from a web
   * search made with enableRichCallback.
   */
  async richSearch(callbackKey: string): Promise<BraveRichResult[]> {
    const params = new URLSearchParams({ callback_key: callbackKey });
    const data = await this.request<Record<string, unknown>>(`/web/rich?${params}`);
    const raw = Array.isArray(data.results) ? data.results : [];

    return raw.map((entry) => {
      const result = asRecord(entry) ?? {};
      const subtype = stringValue(result.subtype) || 'rich';
      const detail =
        asRecord(result[subtype]) ??
        asRecord(result.stock) ??
        asRecord(result.american_football) ??
        asRecord(result.football) ??
        asRecord(result.baseball) ??
        asRecord(result.basketball) ??
        asRecord(result.ice_hockey) ??
        asRecord(result.cricket) ??
        null;

      return {
        title:
          stringValue(asRecord(detail?.asset_info)?.name) ||
          stringValue(asRecord(detail?.location)?.name) ||
          subtype,
        description: stringValue(detail?.description) || '',
        url: stringValue(detail?.url) || undefined,
        type: stringValue(result.type) || 'rich',
        subtype,
        data: detail ?? result,
      };
    });
  }

  /**
   * Convenience: run the two-call Rich Search flow for a query.
   */
  async richSearchForQuery(query: string): Promise<BraveRichResult[]> {
    const web = await this.webSearchDetailed(query, {
      count: this.maxResults,
      enableRichCallback: true,
    });
    if (!web.richHint) return [];
    return this.richSearch(web.richHint.callbackKey);
  }

  /**
   * Admin usage reporting. Requires an admin key (bsk_admin_…), not the
   * subscription token used by the search endpoints.
   */
  async usage(options: BraveUsageOptions): Promise<BraveUsageResponse> {
    if (!this.adminKey) {
      throw new Error(
        'Brave usage reporting needs an Admin API key. Add one under Settings → Providers → Brave Search.'
      );
    }

    const params = new URLSearchParams({
      starting_at: options.startingAt,
      bucket_width: options.bucketWidth ?? '1d',
    });
    if (options.endingAt) params.set('ending_at', options.endingAt);
    appendMany(params, 'group_by', options.groupBy);
    appendMany(params, 'api_key_ids', options.apiKeyIds);
    appendMany(params, 'endpoints', options.endpoints);
    appendMany(params, 'plan_ids', options.planIds);
    if (options.limit !== undefined) params.set('limit', String(toInt(options.limit, 7, 1, 168)));
    if (options.page) params.set('page', options.page.slice(0, 256));

    return this.request<BraveUsageResponse>(`/usage?${params}`, {
      base: BRAVE_ADMIN_BASE_URL,
      auth: 'admin',
    });
  }

  // ─── Private ───

  private webParams(query: string, options?: BraveWebSearchOptions): URLSearchParams {
    const params = new URLSearchParams({
      q: query,
      count: String(toInt(options?.count ?? this.maxResults, this.maxResults, 1, 20)),
      text_decorations: 'false',
      search_lang: normalizeLanguage(options?.searchLang) ?? this.searchLang,
      safesearch: normalizeSafeSearch(options?.safesearch) ?? this.safesearch,
    });

    const country = normalizeCountry(options?.country) ?? this.country;
    if (country) params.set('country', country);
    if (options?.offset !== undefined) {
      params.set('offset', String(toInt(options.offset, 0, 0, 9)));
    }
    if (options?.freshness) params.set('freshness', options.freshness);
    if (options?.resultFilter) {
      params.set(
        'result_filter',
        Array.isArray(options.resultFilter) ? options.resultFilter.join(',') : options.resultFilter
      );
    }
    if (options?.extraSnippets) params.set('extra_snippets', 'true');
    if (options?.enableRichCallback) params.set('enable_rich_callback', 'true');
    if (options?.includeFetchMetadata) params.set('include_fetch_metadata', 'true');
    if (options?.spellcheck !== undefined) params.set('spellcheck', String(options.spellcheck));
    if (options?.operators !== undefined) params.set('operators', String(options.operators));
    if (options?.operatorsFallback !== undefined) {
      params.set('operators_fallback', String(options.operatorsFallback));
    }
    appendGoggles(params, options?.goggles);
    return params;
  }

  private headers(auth: 'search' | 'admin', hasBody = false): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip',
      'Cache-Control': 'no-cache',
    };
    if (hasBody) headers['Content-Type'] = 'application/json';
    if (auth === 'admin') {
      headers.Authorization = `Bearer ${this.adminKey ?? ''}`;
    } else {
      headers['X-Subscription-Token'] = this.apiKey;
    }
    return headers;
  }

  private async request<T>(
    path: string,
    options: {
      base?: string;
      method?: string;
      body?: unknown;
      auth?: 'search' | 'admin';
      timeoutMs?: number;
    } = {}
  ): Promise<T> {
    const response = await fetch(`${options.base ?? BRAVE_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers: this.headers(options.auth ?? 'search', options.body !== undefined),
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(
        `Brave Search API error (${response.status})${await describeError(response)}`
      );
    }

    return (await response.json()) as T;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalization
// ─────────────────────────────────────────────────────────────────────────────

function normalizeWebResult(value: unknown): BraveWebResult | null {
  const r = asRecord(value);
  if (!r) return null;
  const title = stringValue(r.title);
  const url = stringValue(r.url);
  if (!title || !url) return null;
  const profile = asRecord(r.profile);
  const meta = asRecord(r.meta_url);
  const thumbnail = asRecord(r.thumbnail);
  const extra = Array.isArray(r.extra_snippets)
    ? r.extra_snippets.filter((snippet): snippet is string => typeof snippet === 'string')
    : undefined;

  return {
    title,
    url,
    description: stringValue(r.description),
    age: stringValue(r.age) || undefined,
    pageAge: stringValue(r.page_age) || undefined,
    source: stringValue(profile?.name) || stringValue(meta?.hostname) || undefined,
    language: stringValue(r.language) || undefined,
    extraSnippets: extra?.length ? extra : undefined,
    thumbnail: stringValue(thumbnail?.src) || undefined,
  };
}

function normalizeLocalPoi(value: unknown): BraveLocalPoi | null {
  const r = asRecord(value);
  if (!r) return null;
  const id = stringValue(r.id);
  const title = stringValue(r.title);
  if (!id || !title) return null;

  const address = asRecord(r.postal_address);
  const contact = asRecord(r.contact);
  const rating = asRecord(r.rating);
  const thumbnail = asRecord(r.thumbnail);
  const distance = asRecord(r.distance);
  const coordinates = Array.isArray(r.coordinates)
    ? (r.coordinates.filter((n): n is number => typeof n === 'number').slice(0, 2) as [
        number,
        number,
      ])
    : null;
  const categories = Array.isArray(r.categories)
    ? r.categories.filter((c): c is string => typeof c === 'string')
    : [];

  return {
    id,
    title,
    url: stringValue(r.url),
    description: stringValue(r.description),
    address: stringValue(address?.displayAddress) || null,
    phone: stringValue(contact?.telephone) || null,
    priceRange: stringValue(r.price_range) || null,
    rating: numberValue(rating?.rating) ?? numberValue(rating?.value) ?? null,
    reviewCount: numberValue(rating?.count) ?? numberValue(rating?.review_count) ?? null,
    categories,
    thumbnail: stringValue(thumbnail?.src) || null,
    coordinates: coordinates && coordinates.length === 2 ? coordinates : null,
    providerUrl: stringValue(r.provider_url) || null,
    distance:
      distance && typeof distance.value === 'number' && typeof distance.units === 'string'
        ? { value: distance.value, units: distance.units }
        : null,
    openingHours: openingHours(r.opening_hours),
  };
}

function openingHours(value: unknown): string[] | null {
  const hours = asRecord(value);
  if (!hours) return null;
  const lines: string[] = [];
  const currentDay = Array.isArray(hours.current_day) ? hours.current_day : [];
  for (const entry of currentDay) {
    const r = asRecord(entry);
    const opens = stringValue(r?.opens);
    const closes = stringValue(r?.closes);
    if (opens || closes) lines.push(`${opens || '?'}–${closes || '?'}`);
  }
  return lines.length ? lines : null;
}

function extractLocationIds(value: unknown): string[] {
  const container = Array.isArray(value) ? value : asRecord(value)?.results;
  if (!Array.isArray(container)) return [];
  return [
    ...new Set(
      container
        .map((entry) => stringValue(asRecord(entry)?.id))
        .filter((id): id is string => Boolean(id))
    ),
  ].slice(0, 20);
}

function appendMany(
  params: URLSearchParams,
  key: string,
  value: string | string[] | undefined
): void {
  if (!value) return;
  for (const entry of Array.isArray(value) ? value : [value]) {
    if (entry) params.append(key, entry);
  }
}

function appendGoggles(params: URLSearchParams, goggles: string | string[] | undefined): void {
  appendMany(params, 'goggles', goggles);
}

function normalizeCountry(value: unknown): string | null {
  const country = stringValue(value).toUpperCase();
  if (country === 'ALL') return country;
  return /^[A-Z]{2}$/.test(country) ? country : null;
}

function normalizeLanguage(value: unknown): string | null {
  const language = stringValue(value).toLowerCase();
  return /^[a-z]{2}(-[a-z]{2,4})?$/.test(language) ? language : null;
}

function normalizeSafeSearch(value: unknown): BraveSafeSearch | null {
  return value === 'off' || value === 'moderate' || value === 'strict' ? value : null;
}

/** The image endpoint rejects "moderate", so treat it like strict. */
function imageSafeSearch(value: BraveSafeSearch): 'off' | 'strict' {
  return value === 'off' ? 'off' : 'strict';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// URL Classification Helpers
// ─────────────────────────────────────────────────────────────────────────────

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return '';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Factory
// ─────────────────────────────────────────────────────────────────────────────

export function createBraveSearchProvider(
  config: Record<string, unknown>
): BraveSearchProvider | null {
  const apiKey = config.apiKey as string | undefined;
  if (!apiKey) return null;
  return new BraveSearchProvider({
    apiKey,
    adminKey: config.adminKey as string | undefined,
    maxResults: config.maxResults as number,
    maxImages: config.maxImages as number,
    enableImages: config.enableImages as boolean,
    country: config.country as string | undefined,
    searchLang: config.searchLang as string | undefined,
    safesearch: config.safesearch as BraveSafeSearch | undefined,
  });
}

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed =
    typeof value === 'number' ? value : Number.parseInt(String(value ?? '').trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function toBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    return !['false', '0', 'off', 'no'].includes(value.trim().toLowerCase());
  }
  return fallback;
}

/** Surface Brave's own explanation (422s are parameter validation errors). */
async function describeError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: {
        detail?: string;
        code?: string;
        meta?: { errors?: { loc?: string[]; msg?: string }[] };
      };
    };
    const detail =
      body.error?.detail ??
      body.error?.meta?.errors
        ?.map((e) => `${e.loc?.join('.') ?? 'request'}: ${e.msg ?? 'invalid'}`)
        .join('; ') ??
      body.error?.code;
    return detail ? `: ${detail.slice(0, 200)}` : '';
  } catch {
    return '';
  }
}
