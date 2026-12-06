/**
 * Brave Search Provider
 *
 * Full integration with the Brave Search API for product research:
 *
 * - Web Search
 * - Image Search
 * - News Search
 * - LLM Context
 * - Answers (chat completions, streaming and non-streaming)
 * - Local POIs
 * - POI descriptions
 * - Rich Search
 * - Suggestions
 * - Spell check
 * - Admin usage reporting
 *
 * Brave is a SEARCH provider, not an AI provider. It gathers factual data that
 * can be sent to an AI for normalization. Every endpoint uses the same
 * subscription token and the same timeout/error handling so failures are easy
 * to diagnose in Settings → Providers.
 */

import type { SearchOptions, SearchProvider, SearchResult } from '../types';

const BRAVE_BASE_URL = 'https://api.search.brave.com/res/v1';
const BRAVE_ADMIN_BASE_URL = 'https://api.search.brave.com/admin/v1';
const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_ANSWER_MODEL: BraveAnswerModel = 'brave-pro';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type BraveSafeSearch = 'off' | 'moderate' | 'strict';
export type BraveAnswerModel = 'brave-pro' | 'brave';
export type BraveBucketWidth = '1h' | '1d' | '1mo';

export interface BraveConfig {
  apiKey: string;
  /** Admin key (bsk_admin_…) used only by the Usage endpoint. */
  adminKey?: string;
  maxResults?: number;
  maxSources?: number;
  maxImages?: number;
  enableImages?: boolean;
  enableNews?: boolean;
  enableRichResults?: boolean;
  enableLLMContext?: boolean;
  country?: string;
  searchLang?: string;
  safesearch?: BraveSafeSearch;
  answerModel?: BraveAnswerModel;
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

export interface BraveLlmContextOptions {
  country?: string;
  searchLang?: string;
  count?: number;
  safesearch?: BraveSafeSearch;
  spellcheck?: boolean;
  operators?: boolean;
  operatorsFallback?: boolean;
  maximumNumberOfUrls?: number;
  maximumNumberOfTokens?: number;
  contextThresholdMode?: 'disabled' | 'strict' | 'lenient' | 'balanced';
  maximumNumberOfTokensPerUrl?: number;
  goggles?: string | string[];
  freshness?: string;
  enableLocal?: boolean;
  enableSourceMetadata?: boolean;
}

export interface BraveAnswerOptions {
  model?: BraveAnswerModel;
  maxCompletionTokens?: number;
  stream?: boolean;
  webSearchContextSize?: 'low' | 'medium' | 'high';
  userLocation?: {
    city?: string;
    country?: string;
    region?: string;
    timezone?: string;
  };
  country?: string;
  language?: string;
  safesearch?: BraveSafeSearch;
  enableEntities?: boolean;
  enableCitations?: boolean;
  enableResearch?: boolean;
  researchMaximumNumberOfTokensPerQuery?: number;
  researchMaximumNumberOfQueries?: number;
  researchMaximumNumberOfIterations?: number;
  researchMaximumNumberOfSeconds?: number;
  researchMaximumNumberOfResultsPerQuery?: number;
  signal?: AbortSignal;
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

export interface BraveLlmContextItem {
  url?: string;
  title?: string;
  snippets: string[];
}

export interface BraveLlmContext {
  generic: BraveLlmContextItem[];
  poi: BraveLlmContextItem | null;
  map: BraveLlmContextItem[];
  sources: Record<string, unknown>;
}

export interface BraveAnswerSource {
  title?: string;
  url?: string;
  favicon?: string;
  thumbnail?: string;
}

export interface BraveAnswer {
  content: string;
  model: string;
  citations: string[];
  sources: BraveAnswerSource[];
  usage: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  } | null;
}

export interface BraveAnswerStreamChunk {
  content: string;
  model?: string;
  done: boolean;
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
  descriptionGenerated?: string | null;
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

export interface BraveResearchResult {
  webResults: BraveWebResult[];
  images: BraveImageResult[];
  news: BraveNewsResult[];
  richResults: BraveRichResult[];
  context: BraveLlmContext | null;
  manufacturerUrl: string | null;
  retailerUrls: string[];
  documentationUrls: string[];
  sourcesVisited: number;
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
  private readonly maxSources: number;
  private readonly maxImages: number;
  private readonly enableImages: boolean;
  private readonly enableNews: boolean;
  private readonly enableRichResults: boolean;
  private readonly enableLLMContext: boolean;
  private readonly country: string;
  private readonly searchLang: string;
  private readonly safesearch: BraveSafeSearch;
  private readonly answerModel: BraveAnswerModel;

  constructor(config: BraveConfig) {
    this.apiKey = config.apiKey;
    // Settings come from text inputs, so numbers/booleans arrive as strings.
    // Brave rejects count > 20 and non-standard values with a 422.
    this.maxResults = toInt(config.maxResults, 8, 1, 20);
    this.maxSources = toInt(config.maxSources, 10, 1, 20);
    this.maxImages = toInt(config.maxImages, Math.min(this.maxResults, 10), 1, 50);
    this.enableImages = toBoolean(config.enableImages, true);
    this.enableNews = toBoolean(config.enableNews, false);
    this.enableRichResults = toBoolean(config.enableRichResults, false);
    this.enableLLMContext = toBoolean(config.enableLLMContext, false);
    this.adminKey =
      typeof config.adminKey === 'string' && config.adminKey.trim() ? config.adminKey.trim() : null;
    this.country = normalizeCountry(config.country) ?? 'US';
    this.searchLang = normalizeLanguage(config.searchLang) ?? 'en';
    this.safesearch = normalizeSafeSearch(config.safesearch) ?? 'strict';
    this.answerModel = config.answerModel === 'brave' ? 'brave' : DEFAULT_ANSWER_MODEL;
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
   * Full product research: web search + images + news + optional rich results.
   * Returns structured data for the AI to normalize.
   */
  async researchProduct(query: string): Promise<BraveResearchResult> {
    const result: BraveResearchResult = {
      webResults: [],
      images: [],
      news: [],
      richResults: [],
      context: null,
      manufacturerUrl: null,
      retailerUrls: [],
      documentationUrls: [],
      sourcesVisited: 0,
    };

    const promises: Promise<void>[] = [
      this.webSearch(query).then((r) => {
        result.webResults = r;
      }),
    ];
    if (this.enableImages) {
      promises.push(
        this.imageSearch(query).then((r) => {
          result.images = r;
        })
      );
    }
    if (this.enableNews) {
      promises.push(
        this.newsSearch(query).then((r) => {
          result.news = r;
        })
      );
    }
    if (this.enableRichResults) {
      promises.push(
        this.richSearchForQuery(query).then((r) => {
          result.richResults = r;
        })
      );
    }
    if (this.enableLLMContext) {
      promises.push(
        this.llmContext(query).then((context) => {
          result.context = context;
        })
      );
    }

    await Promise.allSettled(promises);

    for (const r of result.webResults) {
      result.sourcesVisited++;
      const domain = getDomain(r.url);

      if (isManufacturer(domain, query)) {
        if (!result.manufacturerUrl) result.manufacturerUrl = r.url;
      } else if (isRetailer(domain)) {
        result.retailerUrls.push(r.url);
      } else if (isDocumentation(r.url, r.title)) {
        result.documentationUrls.push(r.url);
      }
    }

    return result;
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
   * LLM Context: extracted, relevant page content for grounding an answer.
   */
  async llmContext(query: string, options?: BraveLlmContextOptions): Promise<BraveLlmContext> {
    const params = new URLSearchParams({
      q: query,
      country: normalizeCountry(options?.country) ?? this.country,
      search_lang: normalizeLanguage(options?.searchLang) ?? this.searchLang,
      count: String(toInt(options?.count ?? 20, 20, 1, 50)),
      maximum_number_of_urls: String(toInt(options?.maximumNumberOfUrls ?? 20, 20, 1, 50)),
      maximum_number_of_tokens: String(
        toInt(options?.maximumNumberOfTokens ?? 8192, 8192, 1024, 32768)
      ),
      maximum_number_of_tokens_per_url: String(
        toInt(options?.maximumNumberOfTokensPerUrl ?? 4096, 4096, 512, 8192)
      ),
      context_threshold_mode: options?.contextThresholdMode ?? 'lenient',
      spellcheck: String(options?.spellcheck ?? true),
      operators: String(options?.operators ?? true),
      operators_fallback: String(options?.operatorsFallback ?? true),
      enable_source_metadata: String(options?.enableSourceMetadata ?? false),
    });
    if (options?.safesearch) params.set('safesearch', options.safesearch);
    if (options?.freshness) params.set('freshness', options.freshness);
    if (options?.enableLocal !== undefined) params.set('enable_local', String(options.enableLocal));
    appendGoggles(params, options?.goggles);

    const data = await this.request<Record<string, unknown>>(`/llm/context?${params}`);
    const grounding = asRecord(data.grounding);
    const generic = Array.isArray(grounding?.generic)
      ? grounding.generic.map(normalizeContextItem).filter(isContextItem)
      : [];
    const map = Array.isArray(grounding?.map)
      ? grounding.map.map(normalizeContextItem).filter(isContextItem)
      : [];
    const poi = isContextItem(normalizeContextItem(grounding?.poi))
      ? normalizeContextItem(grounding?.poi)
      : null;

    return {
      generic,
      poi,
      map,
      sources: asRecord(data.sources) ?? {},
    };
  }

  /**
   * Answers: a web-grounded answer backed by Brave Search.
   *
   * Non-streaming is the default because it is the easiest shape to render and
   * test. Set `stream: true` and use answersStream() for a token stream.
   */
  async answers(query: string, options?: BraveAnswerOptions): Promise<BraveAnswer> {
    const body = this.answerBody(query, { ...options, stream: false });
    const response = await fetch(`${BRAVE_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: this.headers('search', true),
      body: JSON.stringify(body),
      signal: options?.signal ?? AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      throw new Error(
        `Brave Search API error (${response.status})${await describeError(response)}`
      );
    }

    const text = await response.text();
    const payload = parseMaybeSseJson(text);
    return normalizeAnswer(payload);
  }

  /**
   * Streaming Answers. Yields content chunks as Brave sends them.
   * The caller owns the display; this method only parses the SSE protocol.
   */
  async *answersStream(
    query: string,
    options?: BraveAnswerOptions
  ): AsyncGenerator<BraveAnswerStreamChunk> {
    const body = this.answerBody(query, { ...options, stream: true });
    const response = await fetch(`${BRAVE_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: this.headers('search', true),
      body: JSON.stringify(body),
      signal: options?.signal ?? AbortSignal.timeout(120_000),
    });

    if (!response.ok) {
      throw new Error(
        `Brave Search API error (${response.status})${await describeError(response)}`
      );
    }
    if (!response.body) {
      throw new Error('Brave Answers returned no stream body.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (!data) continue;
          if (data === '[DONE]') {
            yield { content: '', done: true };
            return;
          }
          try {
            const payload = JSON.parse(data) as Record<string, unknown>;
            const choice = firstChoice(payload);
            const delta = asRecord(choice?.delta);
            // Do not trim: a leading space is part of the token stream.
            const content = typeof delta?.content === 'string' ? delta.content : '';
            if (content) {
              yield { content, model: stringValue(payload.model) || undefined, done: false };
            }
          } catch {
            // A malformed keepalive line must not terminate the stream.
          }
        }
      }
      yield { content: '', done: true };
    } finally {
      reader.releaseLock();
    }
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
   * LLM-generated descriptions for POIs (requires the locations plan option).
   */
  async poiDescriptions(ids: string[]): Promise<Record<string, string>> {
    const cleanIds = ids
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (cleanIds.length === 0) return {};

    const params = new URLSearchParams();
    for (const id of cleanIds) params.append('ids', id);

    const data = await this.request<Record<string, unknown>>(`/local/descriptions?${params}`);
    const raw = Array.isArray(data.results) ? data.results : [];
    const descriptions: Record<string, string> = {};

    for (const entry of raw) {
      const record = asRecord(entry);
      const id = stringValue(record?.id);
      const description = stringValue(record?.description);
      if (id && description) descriptions[id] = description;
    }
    return descriptions;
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

  /**
   * Build AI research context from Brave results.
   */
  buildResearchContext(result: BraveResearchResult): string {
    const parts: string[] = [];

    if (result.manufacturerUrl) {
      parts.push(`Manufacturer: ${result.manufacturerUrl}`);
    }
    if (result.retailerUrls.length > 0) {
      parts.push(`Retailers: ${result.retailerUrls.slice(0, 5).join(', ')}`);
    }
    if (result.webResults.length > 0) {
      parts.push('Web Results:');
      for (const r of result.webResults.slice(0, this.maxSources)) {
        parts.push(`- ${r.title}: ${r.description.slice(0, 150)}`);
      }
    }
    if (result.context?.generic.length) {
      parts.push(`LLM context sources: ${result.context.generic.length}`);
    }
    if (result.images.length > 0) {
      parts.push(`Images found: ${result.images.length}`);
      parts.push(
        `Image URLs: ${result.images
          .slice(0, 5)
          .map((i) => i.url)
          .join(', ')}`
      );
    }

    return parts.join('\n');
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

  private answerBody(query: string, options?: BraveAnswerOptions): Record<string, unknown> {
    const body: Record<string, unknown> = {
      messages: [{ role: 'user', content: query }],
      model: options?.model ?? this.answerModel,
      stream: options?.stream ?? false,
      country: (options?.country ?? this.country).toLowerCase(),
      language: normalizeLanguage(options?.language) ?? this.searchLang,
      safesearch: normalizeSafeSearch(options?.safesearch) ?? this.safesearch,
    };

    if (options?.maxCompletionTokens !== undefined) {
      body.max_completion_tokens = toInt(options.maxCompletionTokens, 1024, 1, 32768);
    }
    if (options?.webSearchContextSize || options?.userLocation) {
      body.web_search_options = {
        ...(options.webSearchContextSize
          ? { search_context_size: options.webSearchContextSize }
          : {}),
        ...(options.userLocation
          ? {
              user_location: {
                type: 'approximate',
                approximate: options.userLocation,
              },
            }
          : {}),
      };
    }
    if (options?.enableResearch) {
      body.enable_research = true;
      body.research_maximum_number_of_tokens_per_query = toInt(
        options.researchMaximumNumberOfTokensPerQuery ?? 8192,
        8192,
        1024,
        16384
      );
      body.research_maximum_number_of_queries = toInt(
        options.researchMaximumNumberOfQueries ?? 20,
        20,
        1,
        50
      );
      body.research_maximum_number_of_iterations = toInt(
        options.researchMaximumNumberOfIterations ?? 4,
        4,
        1,
        5
      );
      body.research_maximum_number_of_seconds = toInt(
        options.researchMaximumNumberOfSeconds ?? 180,
        180,
        1,
        300
      );
      body.research_maximum_number_of_results_per_query = toInt(
        options.researchMaximumNumberOfResultsPerQuery ?? 30,
        30,
        1,
        60
      );
    }
    // These are only supported with stream=true and not in research mode.
    if (options?.enableEntities && options.stream && !options.enableResearch) {
      body.enable_entities = true;
    }
    if (options?.enableCitations && options.stream && !options.enableResearch) {
      body.enable_citations = true;
    }
    return body;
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

function normalizeContextItem(value: unknown): BraveLlmContextItem {
  const r = asRecord(value) ?? {};
  return {
    url: stringValue(r.url) || undefined,
    title: stringValue(r.title) || undefined,
    snippets: Array.isArray(r.snippets)
      ? r.snippets.filter((snippet): snippet is string => typeof snippet === 'string')
      : [],
  };
}

function isContextItem(value: BraveLlmContextItem): boolean {
  return Boolean(value.url || value.title || value.snippets.length > 0);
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

function normalizeAnswer(payload: unknown): BraveAnswer {
  const r = asRecord(payload);
  const choice = firstChoice(r);
  const message = asRecord(choice?.message);
  const delta = asRecord(choice?.delta);
  const usage = asRecord(r?.usage);
  const citations = Array.isArray(r?.citations)
    ? r.citations
        .map((citation) =>
          typeof citation === 'string'
            ? citation
            : stringValue(asRecord(citation)?.url) || stringValue(asRecord(citation)?.title)
        )
        .filter((citation) => citation.length > 0)
    : [];
  const sources: BraveAnswerSource[] = [];
  if (Array.isArray(r?.sources)) {
    for (const source of r.sources) {
      const s = asRecord(source);
      if (!s) continue;
      const title = stringValue(s.title);
      const url = stringValue(s.url);
      const favicon = stringValue(s.favicon);
      const thumbnail = stringValue(s.thumbnail);
      if (!title && !url) continue;
      sources.push({
        title: title || undefined,
        url: url || undefined,
        favicon: favicon || undefined,
        thumbnail: thumbnail || undefined,
      });
    }
  }

  return {
    content:
      stringValue(message?.content) || stringValue(delta?.content) || stringValue(r?.content),
    model: stringValue(r?.model) || DEFAULT_ANSWER_MODEL,
    citations,
    sources,
    usage: usage
      ? {
          promptTokens: numberValue(usage.prompt_tokens) ?? undefined,
          completionTokens: numberValue(usage.completion_tokens) ?? undefined,
          totalTokens: numberValue(usage.total_tokens) ?? undefined,
        }
      : null,
  };
}

function firstChoice(payload: Record<string, unknown> | null | undefined) {
  return Array.isArray(payload?.choices) ? asRecord(payload.choices[0]) : null;
}

function parseMaybeSseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Some gateways answer with SSE even when stream=false. Aggregate the
    // content deltas so the caller still gets a usable answer.
    let content = '';
    let model = '';
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const payload = JSON.parse(data) as Record<string, unknown>;
        const choice = firstChoice(payload);
        const delta = asRecord(choice?.delta);
        content += typeof delta?.content === 'string' ? delta.content : '';
        model ||= stringValue(payload.model);
      } catch {
        // Ignore keepalives.
      }
    }
    return { choices: [{ message: { content } }], model };
  }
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

const RETAILER_DOMAINS = new Set([
  'amazon.com',
  'bestbuy.com',
  'walmart.com',
  'newegg.com',
  'ebay.com',
  'target.com',
  'costco.com',
  'bhphotovideo.com',
  'microcenter.com',
  'adorama.com',
  'staples.com',
  'homedepot.com',
  'lowes.com',
]);

function isRetailer(domain: string): boolean {
  return RETAILER_DOMAINS.has(domain) || domain.includes('shop') || domain.includes('store');
}

function isManufacturer(domain: string, query: string): boolean {
  const brand = query.split(' ')[0]?.toLowerCase() ?? '';
  return domain.includes(brand) && !isRetailer(domain);
}

function isDocumentation(url: string, title: string): boolean {
  const lower = (url + title).toLowerCase();
  return (
    lower.includes('spec') ||
    lower.includes('manual') ||
    lower.includes('datasheet') ||
    lower.includes('documentation')
  );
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
    maxSources: config.maxSources as number,
    maxImages: config.maxImages as number,
    enableImages: config.enableImages as boolean,
    enableNews: config.enableNews as boolean,
    enableRichResults: config.enableRichResults as boolean,
    enableLLMContext: config.enableLLMContext as boolean,
    country: config.country as string | undefined,
    searchLang: config.searchLang as string | undefined,
    safesearch: config.safesearch as BraveSafeSearch | undefined,
    answerModel: config.answerModel as BraveAnswerModel | undefined,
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
