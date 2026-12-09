/**
 * SerpAPI Search Provider
 *
 * Implements SearchProvider using SerpAPI's Google Shopping engine.
 * Returns structured product search results with prices, images, and ratings.
 *
 * The Google Product API is used for the product detail view: gallery images,
 * every seller/store with its price, and Google's price history when available.
 */

import type {
  LookupProduct,
  ProductDetail,
  ProductPricePoint,
  ProductRatingBreakdown,
  ProductReview,
  ProductSeller,
} from '@/lib/products/lookup-types';
import { isRealStore } from '@/lib/products/sellers';
import type { SearchOptions, SearchProvider, SearchResult } from './types';

const SERPAPI_BASE_URL = 'https://serpapi.com/search.json';
const REQUEST_TIMEOUT_MS = 30_000;

/** DerList is a product catalogue: always search Google Shopping, never organic web. */
const DEFAULT_ENGINE = 'google_shopping';
/** Device location for localized prices and availability. */
const DEFAULT_LOCATION = 'Ohio, United States';
const DEFAULT_LANGUAGE = 'en';
const DEFAULT_COUNTRY = 'us';
/** Upper bound when merging stores across immersive pages. */
const MAX_DETAIL_STORES = 50;

interface SerpApiConfig {
  apiKey: string;
  /** Search engine: google_shopping, walmart, etc. */
  engine?: string;
  /** Location for localized results */
  location?: string;
  /** Language code */
  language?: string;
  /** Country code (e.g. us, uk) */
  country?: string;
}

export type SerpApiShoppingProduct = LookupProduct;
export type SerpApiSeller = ProductSeller;
export type SerpApiPricePoint = ProductPricePoint;
export type SerpApiReview = ProductReview;
export type SerpApiRatingBreakdown = ProductRatingBreakdown;
export type SerpApiProductDetail = ProductDetail;

export class SerpApiProvider implements SearchProvider {
  readonly id = 'serpapi';
  readonly name = 'SerpAPI';

  private readonly apiKey: string;
  private readonly engine: string;
  private readonly location: string | undefined;
  private readonly language: string;
  private readonly country: string | undefined;

  constructor(config: SerpApiConfig) {
    this.apiKey = config.apiKey;
    // The catalogue only offers Google Shopping, so a stale saved engine value
    // must not turn organic web pages into "products".
    this.engine = DEFAULT_ENGINE;
    this.location = config.location?.trim() || DEFAULT_LOCATION;
    this.language = config.language?.trim() || DEFAULT_LANGUAGE;
    this.country = config.country?.trim() || DEFAULT_COUNTRY;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    const products = await this.searchProducts(query, options);
    return products.map((product) => ({
      title: product.title,
      url: product.url ?? '',
      price: product.price,
      currency: product.currency,
      image: product.image,
      retailer: product.retailer,
      rating: product.rating,
      reviewCount: product.reviewCount,
      snippet: product.snippet,
      inStock: true,
    }));
  }

  /**
   * Google Shopping search with the identifiers needed for the detail request.
   */
  async searchProducts(query: string, options?: SearchOptions): Promise<SerpApiShoppingProduct[]> {
    const params = new URLSearchParams({
      engine: this.engine,
      q: query,
      api_key: this.apiKey,
      num: String(Math.min(options?.maxResults ?? 10, 40)),
      hl: this.language,
    });
    this.applyLocale(params);

    if (options?.minPrice) {
      params.set('tbs', `mr:1,price:1,ppr_min:${options.minPrice}`);
    }
    if (options?.maxPrice) {
      const existing = params.get('tbs') ?? '';
      const maxPart = `ppr_max:${options.maxPrice}`;
      params.set('tbs', existing ? `${existing},${maxPart}` : `mr:1,price:1,${maxPart}`);
    }

    if (options?.sort === 'price_low') {
      params.set('tbs', `${params.get('tbs') ?? ''},p_ord:p`);
    } else if (options?.sort === 'price_high') {
      params.set('tbs', `${params.get('tbs') ?? ''},p_ord:pd`);
    } else if (options?.sort === 'rating') {
      params.set('tbs', `${params.get('tbs') ?? ''},p_ord:rv`);
    }

    const data = await this.request(params);
    // Google Shopping only. Organic pages are not products and would break the
    // product-only result list, so they are never used as a fallback.
    const rows = Array.isArray(data.shopping_results) ? data.shopping_results : [];

    return rows
      .map((row) => normalizeShoppingProduct(row))
      .filter((row): row is SerpApiShoppingProduct => row !== null)
      .filter((row) => options?.allowMarketplaceResults || isRealStore(row.retailer, row.url));
  }

  /**
   * Google Product detail for one shopping result.
   *
   * Pass the `product_id` returned by Google Shopping, or its
   * `immersive_product_page_token` for an exact offer/variant.
   *
   * A page token uses Google Immersive Product for the richer seller list and
   * media, merged with a Google Product product_id lookup because only the
   * product_id path returns Google's price history.
   */
  async getProductDetail(input: {
    productId?: string | null;
    pageToken?: string | null;
  }): Promise<SerpApiProductDetail> {
    const productId = input.productId?.trim() || null;
    const pageToken = input.pageToken?.trim() || null;
    if (!productId && !pageToken) {
      throw new Error('A product id or page token is required.');
    }

    if (pageToken) {
      return this.getPageTokenDetail(productId, pageToken);
    }

    const data = await this.fetchGoogleProductPage({ productId });
    return normalizeProductDetail(data, productId, null);
  }

  /**
   * Google Immersive Product returns up to 13 stores per page and richer
   * variants/media, but no price history. Google Product's product_id request
   * returns price history, so both are merged. A missing page token still
   * falls back to whichever request succeeded.
   */
  private async getPageTokenDetail(
    productId: string | null,
    pageToken: string
  ): Promise<SerpApiProductDetail> {
    const [immersiveResult, productResult] = await Promise.allSettled([
      this.fetchImmersivePage(pageToken),
      productId ? this.fetchGoogleProductPage({ productId }) : Promise.resolve(null),
    ]);

    const immersive = immersiveResult.status === 'fulfilled' ? immersiveResult.value : null;
    const product = productResult.status === 'fulfilled' ? productResult.value : null;
    if (!immersive && !product) {
      const reason = immersiveResult.status === 'rejected' ? immersiveResult.reason : null;
      throw reason instanceof Error ? reason : new Error('SerpAPI could not load this product.');
    }

    const immersiveProduct = immersive ? (asRecord(immersive.product_results) ?? {}) : {};
    const productProduct = product ? (asRecord(product.product_results) ?? {}) : {};
    let stores = mergeStoreRows(immersiveProduct.stores, productProduct.stores);

    // One extra store page gives up to 26 sellers without multiplying credits.
    const nextPageToken = text(immersiveProduct.stores_next_page_token);
    if (immersive && nextPageToken) {
      try {
        const nextPage = await this.fetchImmersivePage(pageToken, nextPageToken);
        const nextProduct = asRecord(nextPage.product_results) ?? {};
        stores = mergeStoreRows(stores, nextProduct.stores);
      } catch {
        // Keep the first page's sellers when a follow-up page fails.
      }
    }

    return normalizeProductDetail(
      { product_results: { ...productProduct, ...immersiveProduct, stores } },
      productId,
      pageToken
    );
  }

  private async fetchImmersivePage(pageToken: string, nextPageToken?: string) {
    const params = new URLSearchParams({
      engine: 'google_immersive_product',
      api_key: this.apiKey,
      page_token: pageToken,
      more_stores: 'true',
      hl: this.language,
    });
    if (nextPageToken) params.set('next_page_token', nextPageToken);
    this.applyLocale(params);
    return this.request(params);
  }

  private async fetchGoogleProductPage(input: {
    productId?: string | null;
    pageToken?: string | null;
  }) {
    const params = new URLSearchParams({
      engine: 'google_product',
      api_key: this.apiKey,
      hl: this.language,
    });
    if (input.pageToken) {
      params.set('page_token', input.pageToken);
    } else if (input.productId) {
      params.set('product_id', input.productId);
      // product_id searches omit ratings, reviews and variants without this.
      params.set('offer_view', '1');
    }
    this.applyLocale(params);
    return this.request(params);
  }

  private applyLocale(params: URLSearchParams) {
    if (this.location) params.set('location', this.location);
    if (this.country) params.set('gl', this.country);
  }

  private async request(params: URLSearchParams): Promise<Record<string, unknown>> {
    const response = await fetch(`${SERPAPI_BASE_URL}?${params.toString()}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const error = await response.text().catch(() => '');
      throw new Error(
        `SerpAPI error (${response.status})${error ? `: ${error.slice(0, 300)}` : ''}`
      );
    }

    const data = (await response.json().catch(() => null)) as unknown;
    if (!data || typeof data !== 'object') {
      throw new Error('SerpAPI returned an invalid response.');
    }
    return data as Record<string, unknown>;
  }
}

/**
 * Create a SerpAPI provider from a config object.
 */
export function createSerpApiProvider(config: Record<string, unknown>): SerpApiProvider | null {
  const apiKey = config.apiKey as string | undefined;
  if (!apiKey) return null;

  return new SerpApiProvider({
    apiKey,
    engine: (config.engine as string) ?? undefined,
    location: (config.location as string) ?? undefined,
    language: (config.language as string) ?? undefined,
    country: (config.country as string) ?? undefined,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalization
// ─────────────────────────────────────────────────────────────────────────────

function normalizeShoppingProduct(value: unknown): SerpApiShoppingProduct | null {
  const item = asRecord(value);
  if (!item) return null;

  const title = text(item.title);
  if (!title) return null;

  const thumbnails = strings(item.thumbnails);
  const image = absoluteImage(text(item.thumbnail) ?? thumbnails[0] ?? null);

  return {
    productId: text(item.product_id),
    pageToken: text(item.immersive_product_page_token) ?? text(item.page_token),
    title,
    url: absoluteLink(text(item.product_link) ?? text(item.link)),
    image,
    images: Array.from(
      new Set(
        [image, ...thumbnails.map(absoluteImage)].filter((url): url is string => Boolean(url))
      )
    ),
    price: number(item.extracted_price) ?? price(text(item.price)),
    oldPrice: number(item.extracted_old_price) ?? price(text(item.old_price)),
    // Google Shopping is requested with the account's locale; prices are not
    // always accompanied by a currency code, so the UI's currency is used.
    currency: text(item.currency)?.toUpperCase() ?? 'USD',
    retailer: text(item.source) ?? text(item.merchant),
    rating: number(item.rating),
    reviewCount: integer(item.reviews),
    snippet: text(item.snippet),
    tag: text(item.tag) ?? text(item.badge),
  };
}

function normalizeProductDetail(
  value: Record<string, unknown>,
  productId: string | null,
  pageToken: string | null
): SerpApiProductDetail {
  const product = asRecord(value.product_results) ?? {};
  const insights = asRecord(product.price_insights) ?? {};
  const about = asRecord(product.about_the_product);

  const stores = Array.isArray(product.stores) ? product.stores : [];
  const sellers = stores
    .map((store): SerpApiSeller | null => {
      const row = asRecord(store);
      if (!row) return null;
      const name = text(row.name);
      if (!name) return null;

      const details = strings(row.details_and_offers);
      const availability =
        details.find((detail) => /stock|available|sold|shipping/i.test(detail)) ??
        details[0] ??
        null;

      return {
        name,
        link: absoluteLink(text(row.link)),
        title: text(row.title),
        price: number(row.extracted_price) ?? price(text(row.price)),
        originalPrice: number(row.extracted_old_price) ?? price(text(row.old_price)),
        currency:
          text(row.currency)?.toUpperCase() ?? text(insights.currency)?.toUpperCase() ?? 'USD',
        shipping: text(row.shipping),
        total: number(row.extracted_total) ?? price(text(row.total)),
        availability,
        logo: absoluteImage(text(row.logo)),
      };
    })
    .filter((seller): seller is SerpApiSeller => seller !== null)
    .filter((seller) => isRealStore(seller.name, seller.link))
    .sort((a, b) => {
      // Stores are always shown cheapest-first; unknown prices go last.
      if (a.price == null && b.price == null) return a.name.localeCompare(b.name);
      if (a.price == null) return 1;
      if (b.price == null) return -1;
      return a.price - b.price || a.name.localeCompare(b.name);
    });

  const priceHistoryAvailable = insights.price_history === true;
  const historyStores = Array.isArray(insights.stores) ? insights.stores : [];
  const priceHistory: SerpApiPricePoint[] = [];

  if (priceHistoryAvailable) {
    for (const entry of historyStores) {
      const row = asRecord(entry);
      if (!row) continue;
      const seller = text(row.name);
      const points = Array.isArray(row.prices) ? row.prices : [];
      for (const point of points) {
        const record = asRecord(point);
        if (!record) continue;
        const amount = number(record.price) ?? price(text(record.price));
        const date = normalizeDate(text(record.date));
        if (amount == null || !date) continue;
        priceHistory.push({ date, price: amount, seller });
      }
    }
    priceHistory.sort((a, b) => a.date.localeCompare(b.date));
  }

  const attributes = collectAttributes(product);
  const reviews = normalizeReviews(product.user_reviews);
  const ratings = normalizeRatings(product.ratings);
  const variantImages = collectVariantImages(product);
  const thumbnails = strings(product.thumbnails);
  const reviewImages = strings(product.reviews_images);
  const images = Array.from(
    new Set(
      [...thumbnails, ...reviewImages, ...variantImages]
        .map(absoluteImage)
        .filter((url): url is string => Boolean(url))
    )
  );

  const cheapest = sellers.reduce<SerpApiSeller | null>(
    (best, seller) =>
      seller.price != null && (best?.price == null || seller.price < best.price) ? seller : best,
    null
  );

  return {
    productId,
    pageToken: text(product.page_token) ?? pageToken,
    title: text(product.title) ?? 'Product details',
    brand: text(product.brand),
    description: text(about?.description) ?? text(product.top_insights_summary),
    rating: number(product.rating),
    reviewCount: integer(product.reviews),
    price: cheapest?.price ?? price(text(product.price_range)),
    priceRange: text(product.price_range),
    currency: text(insights.currency)?.toUpperCase() ?? cheapest?.currency ?? 'USD',
    images,
    sellers,
    reviews,
    ratings,
    priceHistory,
    priceHistoryAvailable: priceHistoryAvailable && priceHistory.length > 0,
    attributes,
    url: cheapest?.link ?? sellers.find((seller) => seller.link)?.link ?? null,
  };
}

/** Merge seller rows from immersive/product pages, de-duplicating by link or name. */
function mergeStoreRows(...groups: unknown[]): unknown[] {
  const merged: unknown[] = [];
  const seen = new Set<string>();

  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const entry of group) {
      const row = asRecord(entry);
      if (!row) continue;
      const link = text(row.link);
      const key = link ? `link:${link}` : `name:${text(row.name) ?? ''}|${text(row.title) ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(row);
      if (merged.length >= MAX_DETAIL_STORES) return merged;
    }
  }

  return merged;
}

function normalizeReviews(value: unknown): ProductReview[] {
  const rows = Array.isArray(value) ? value : [];
  return rows
    .map((entry): ProductReview | null => {
      const row = asRecord(entry);
      if (!row) return null;
      const title = text(row.title);
      const body = text(row.text);
      if (!title && !body) return null;

      return {
        title,
        text: body,
        author: text(row.user_name),
        source: text(row.source),
        rating: number(row.rating),
        date: text(row.date),
        link: absoluteLink(text(row.link)),
        avatar: absoluteImage(text(row.icon)),
        images: strings(row.images)
          .map(absoluteImage)
          .filter((url): url is string => Boolean(url)),
      };
    })
    .filter((review): review is ProductReview => review !== null)
    .slice(0, 20);
}

function normalizeRatings(value: unknown): ProductRatingBreakdown[] {
  const rows = Array.isArray(value) ? value : [];
  return rows
    .map((entry): ProductRatingBreakdown | null => {
      const row = asRecord(entry);
      if (!row) return null;
      const stars = integer(row.stars);
      const count = integer(row.amount);
      if (stars == null || count == null || stars < 1 || stars > 5) return null;
      return { stars, count };
    })
    .filter((rating): rating is ProductRatingBreakdown => rating !== null)
    .sort((a, b) => b.stars - a.stars);
}

function collectAttributes(product: Record<string, unknown>) {
  const attributes: Array<{ name: string; value: string }> = [];
  const seen = new Set<string>();

  const add = (name: string | null, value: string | null) => {
    if (!name || !value) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    attributes.push({ name, value });
  };

  if (Array.isArray(product.product_attributes)) {
    for (const entry of product.product_attributes) {
      const row = asRecord(entry);
      if (row) add(text(row.name), text(row.value));
    }
  }

  const about = asRecord(product.about_the_product);
  if (about && Array.isArray(about.features)) {
    for (const entry of about.features) {
      const row = asRecord(entry);
      if (row) add(text(row.title), text(row.value));
    }
  }

  return attributes.slice(0, 40);
}

function collectVariantImages(product: Record<string, unknown>): string[] {
  const images: string[] = [];
  if (!Array.isArray(product.variants)) return images;

  for (const entry of product.variants) {
    const row = asRecord(entry);
    if (!row) continue;
    const items = Array.isArray(row.items) ? row.items : [];
    for (const item of items) {
      const record = asRecord(item);
      const name = record ? text(record.name) : null;
      if (!name || name.toLowerCase().startsWith('any ')) continue;
      const image = absoluteImage(text(record?.image));
      if (image) images.push(image);
      if (images.length >= 12) return images;
    }
  }

  return images;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function number(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') return price(value);
  return null;
}

function integer(value: unknown): number | null {
  const parsed = number(value);
  return parsed == null ? null : Math.round(parsed);
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && Boolean(entry.trim()))
    : [];
}

function price(value: string | null | undefined): number | null {
  if (!value) return null;
  const cleaned = value.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** SerpAPI returns protocol-relative Google image URLs. */
function absoluteImage(value: string | null): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value.replace(/^\/+/, '')}`;
}

/** Shopping links may be `google.com/shopping/...` without a protocol. */
function absoluteLink(value: string | null): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value.replace(/^\/+/, '')}`;
}

function normalizeDate(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return value.slice(0, 40);
}
