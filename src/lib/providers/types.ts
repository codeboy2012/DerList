/**
 * Provider Types
 *
 * Clean interfaces for external product lookup providers. Providers answer
 * requests and know nothing about wishlists or products.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Search Provider
// ─────────────────────────────────────────────────────────────────────────────

export interface SearchProvider {
  readonly id: string;
  readonly name: string;

  /**
   * Search for products by query string.
   */
  search(query: string, options?: SearchOptions): Promise<SearchResult[]>;

  /**
   * Check if this provider is configured and reachable.
   */
  isAvailable(): boolean;
}

export interface SearchOptions {
  maxResults?: number;
  /** Country/region code (e.g., 'us', 'uk') */
  region?: string;
  /** Price range filter */
  minPrice?: number;
  maxPrice?: number;
  /** Sort order */
  sort?: 'relevance' | 'price_low' | 'price_high' | 'rating';
  /**
   * Keep marketplace rows (eBay, Etsy, and similar) in the product results.
   * Used when resolving an already-saved product by name; display searches
   * still exclude marketplaces by default.
   */
  allowMarketplaceResults?: boolean;
}

export interface SearchResult {
  title: string;
  url: string;
  price: number | null;
  currency: string;
  image: string | null;
  retailer: string | null;
  rating: number | null;
  reviewCount: number | null;
  /** Brief description or snippet */
  snippet: string | null;
  /** Whether the item is in stock */
  inStock: boolean | null;
}
