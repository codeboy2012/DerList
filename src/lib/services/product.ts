/**
 * Product draft types shared by the deterministic importers.
 *
 * DerList only extracts product data from a URL (or the user's manual entry).
 */

export interface ProductDraftMeta {
  asin?: string;
  amazonCountry?: string;
  directExtractionFailed?: boolean;
  failureReason?: string;
}

export interface ProductDraft {
  title: string;
  description?: string;
  url?: string;
  image?: string;
  brand?: string;
  retailer?: string;
  currentPrice?: number;
  originalPrice?: number;
  currency?: string;
  dealInfo?: string;
  category?: string;
  sku?: string;
  mpn?: string;
  gtin?: string;
  asin?: string;
  upc?: string;
  /** Where this draft came from. */
  source: 'search' | 'import' | 'manual';
  /** 0-100 confidence in the data quality. */
  confidence: number;
  /** Internal importer metadata (for import decisions, never persisted). */
  _meta?: ProductDraftMeta;
}
