/**
 * Product lookup types shared by the server routes and the client tab.
 *
 * SerpAPI supplies the catalogue matches and product data (gallery, sellers,
 * and price history) for the selected product.
 */

export interface ExistingImportItem {
  title: string;
  url: string | null;
}

export interface LookupWebResult {
  title: string;
  url: string;
  domain: string;
  snippet: string | null;
  score: number | null;
}

export interface LookupProduct {
  productId: string | null;
  pageToken: string | null;
  title: string;
  url: string | null;
  image: string | null;
  images: string[];
  price: number | null;
  oldPrice: number | null;
  currency: string;
  retailer: string | null;
  rating: number | null;
  reviewCount: number | null;
  snippet: string | null;
  tag: string | null;
}

export interface LookupResponse {
  success: boolean;
  query?: string;
  products?: LookupProduct[];
  webResults?: LookupWebResult[];
  providers?: string[];
  total?: number;
  tookMs?: number | null;
  serpapiConfigured?: boolean;
  warning?: string;
  error?: string;
  code?:
    'serpapi_required' | 'no_search_provider' | 'not_configured' | 'no_results' | 'gateway_error';
}

export interface ProductSeller {
  name: string;
  link: string | null;
  title: string | null;
  price: number | null;
  originalPrice: number | null;
  currency: string;
  shipping: string | null;
  total: number | null;
  availability: string | null;
  logo: string | null;
}

export interface ProductReview {
  title: string | null;
  text: string | null;
  author: string | null;
  source: string | null;
  rating: number | null;
  date: string | null;
  link: string | null;
  avatar: string | null;
  images: string[];
}

export interface ProductRatingBreakdown {
  stars: number;
  count: number;
}

export interface ProductPricePoint {
  date: string;
  price: number;
  seller: string | null;
}

export interface ProductDetail {
  productId: string | null;
  pageToken: string | null;
  title: string;
  brand: string | null;
  description: string | null;
  rating: number | null;
  reviewCount: number | null;
  price: number | null;
  priceRange: string | null;
  currency: string;
  images: string[];
  sellers: ProductSeller[];
  reviews: ProductReview[];
  ratings: ProductRatingBreakdown[];
  priceHistory: ProductPricePoint[];
  priceHistoryAvailable: boolean;
  attributes: Array<{ name: string; value: string }>;
  url: string | null;
}

export interface ProductDetailResponse {
  success: boolean;
  detail?: ProductDetail;
  error?: string;
  code?: 'serpapi_required' | 'invalid_request';
}

export interface ProductEnrichmentSeller {
  id: string;
  name: string;
  logo: string;
  price: string;
  shipping: string;
  tax: string;
  coupon: string;
  promoCode: string;
  url: string;
  availability: string;
  notes: string;
  lastChecked: string;
  isPreferred: boolean;
  isVerified: boolean;
}

export interface ProductEnrichmentSpec {
  id: string;
  key: string;
  value: string;
  unit: string;
}

/** How a Google Shopping result was tied to the saved product. */
export type ProductMatchMethod =
  'stored' | 'gtin' | 'mpn' | 'title' | 'url' | 'name' | 'url-only' | 'none';

/** A plain-language result that says whether a catalog match is trustworthy. */
export interface ProductMatchConfirmation {
  confirmed: boolean;
  method: ProductMatchMethod;
  message: string;
  candidateTitle?: string;
  candidateUrl?: string;
}

/** A reviewable draft returned by the full product editor's Fetch All Info action. */
export interface ProductEnrichment {
  /** Where the draft came from: Google Shopping or the saved product URL. */
  provider: 'SerpAPI' | 'URL';
  title: string;
  description: string | null;
  brand: string | null;
  url: string | null;
  image: string | null;
  retailer: string | null;
  currentPrice: string | null;
  originalPrice: string | null;
  currency: string;
  images: string[];
  sellers: ProductEnrichmentSeller[];
  specs: ProductEnrichmentSpec[];
  priceHistory: ProductPricePoint[];
  rating: number | null;
  reviewCount: number | null;
  priceRange: string | null;
  serpapiProductId: string | null;
  serpapiPageToken: string | null;
}

export interface ProductEnrichmentResponse {
  success: boolean;
  enrichment?: ProductEnrichment;
  /** Present on every successful fetch, including URL-only results. */
  match?: ProductMatchConfirmation;
  error?: string;
  code?: 'serpapi_required' | 'no_results';
}
