import type {
  LookupProduct,
  ProductDetail,
  ProductEnrichment,
  ProductEnrichmentSeller,
  ProductEnrichmentSpec,
  ProductMatchConfirmation,
} from './lookup-types';

export interface EnrichmentTarget {
  title: string;
  brand: string | null;
  url: string | null;
}

/** The fields Fetch All Info needs from a saved URL import. */
export interface UrlEnrichmentInput {
  canonicalUrl: string;
  title: string;
  description: string | null;
  brand: string | null;
  retailer: string | null;
  image: string | null;
  gallery: string[];
  currentPrice: number | null;
  currency: string;
}

/**
 * Build an editor draft from the saved product URL itself. This keeps the
 * exact product when Google Shopping has no match, instead of returning an
 * error or a different product found by name.
 */
export function buildUrlEnrichment(data: UrlEnrichmentInput): ProductEnrichment {
  const images = Array.from(
    new Set([data.image, ...data.gallery].filter((image): image is string => Boolean(image)))
  );

  return {
    provider: 'URL',
    title: data.title,
    description: data.description,
    brand: data.brand,
    url: data.canonicalUrl,
    image: images[0] ?? null,
    retailer: data.retailer,
    currentPrice: data.currentPrice != null ? data.currentPrice.toFixed(2) : null,
    originalPrice: null,
    currency: data.currency || 'USD',
    images,
    sellers: [],
    specs: [],
    priceHistory: [],
    rating: null,
    reviewCount: null,
    priceRange: null,
    serpapiProductId: null,
    serpapiPageToken: null,
  };
}

/**
 * Pick the closest Google Shopping result for a saved product. SerpAPI already
 * returns relevant results, but the first row is not always the same variant
 * when a title includes a model number or a retailer suffix.
 */
export function pickBestProduct(
  products: LookupProduct[],
  target: EnrichmentTarget
): LookupProduct | null {
  const candidates = products.filter((product) => product.productId || product.pageToken);
  if (candidates.length === 0) return null;

  const targetTokens = tokenSet(target.title);
  if (targetTokens.size === 0) return candidates[0];
  const targetNormalized = normalizeTitle(target.title);
  const brandTokens = tokenSet(target.brand);
  const targetHost = hostname(target.url);

  let best = candidates[0];
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const candidate of candidates) {
    const candidateTokens = tokenSet(candidate.title);
    const candidateNormalized = normalizeTitle(candidate.title);
    const candidateHost = hostname(candidate.url);

    let score = 0;
    for (const token of targetTokens) {
      if (candidateTokens.has(token)) score += 2;
    }
    for (const token of brandTokens) {
      if (candidateTokens.has(token)) score += 1;
    }

    if (targetNormalized && candidateNormalized) {
      if (candidateNormalized === targetNormalized) score += 6;
      else if (
        candidateNormalized.includes(targetNormalized) ||
        targetNormalized.includes(candidateNormalized)
      ) {
        score += 2;
      }
    }

    if (targetHost && candidateHost === targetHost) score += 3;
    // Prefer a title of similar length when the token overlap is equal.
    score -= Math.abs(candidateTokens.size - targetTokens.size) * 0.05;

    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
}

/**
 * Decide whether a Google Shopping result is the same product as the saved
 * URL product. Sellers are only merged when this check passes, so a similar
 * name or a different model number cannot replace the saved product's offers.
 */
export function confirmProductMatch(
  target: {
    title: string;
    brand: string | null;
    url: string | null;
    gtin?: string | null;
    mpn?: string | null;
  },
  candidate: LookupProduct,
  searchedByIdentifier: 'gtin' | 'mpn' | null = null
): ProductMatchConfirmation {
  const details = {
    candidateTitle: candidate.title,
    candidateUrl: candidate.url ?? undefined,
  };

  if (target.gtin?.trim() && searchedByIdentifier === 'gtin') {
    return {
      confirmed: true,
      method: 'gtin',
      message: 'Same product confirmed by its GTIN.',
      ...details,
    };
  }
  if (target.brand?.trim() && target.mpn?.trim() && searchedByIdentifier === 'mpn') {
    return {
      confirmed: true,
      method: 'mpn',
      message: 'Same product confirmed by its brand and MPN.',
      ...details,
    };
  }

  const targetNormalized = normalizeTitle(target.title);
  const candidateNormalized = normalizeTitle(candidate.title);
  const targetTokens = tokenSet(target.title);
  const candidateTokens = tokenSet(candidate.title);
  let shared = 0;
  for (const token of targetTokens) {
    if (candidateTokens.has(token)) shared += 1;
  }
  const coverage = targetTokens.size > 0 ? shared / targetTokens.size : 0;
  const numbersMatch = hasCompatibleNumbers(target.title, candidate.title);
  const hasExtraVariant = [...candidateTokens].some(
    (token) => !targetTokens.has(token) && VARIANT_MARKERS.has(token)
  );

  if (targetNormalized && targetNormalized === candidateNormalized) {
    return {
      confirmed: true,
      method: 'title',
      message: 'Same product confirmed by an exact title match.',
      ...details,
    };
  }
  if (hasExtraVariant) {
    return {
      confirmed: false,
      method: 'none',
      message: 'Google Shopping found a different model variant. Only the saved URL data was used.',
      ...details,
    };
  }
  if (coverage >= 0.8 && numbersMatch) {
    return {
      confirmed: true,
      method: 'title',
      message: 'Same product confirmed by its title and model numbers.',
      ...details,
    };
  }

  return {
    confirmed: false,
    method: 'none',
    message:
      'Google Shopping found a similar listing, but it could not be confirmed as the same product. Only the saved URL data was used.',
    ...details,
  };
}

/**
 * Convert SerpAPI's detailed product response into the shape the full product
 * editor stores. The cheapest real store is the preferred seller, matching
 * Product Lookup and the public product experience.
 */
export function buildProductEnrichment(
  detail: ProductDetail,
  overrides: {
    productId?: string | null;
    pageToken?: string | null;
    /** The Google Shopping result URL found for a saved item. */
    url?: string | null;
  } = {}
): ProductEnrichment {
  const pricedIndex = detail.sellers.findIndex((seller) => seller.price != null);
  const preferredIndex = pricedIndex >= 0 ? pricedIndex : detail.sellers.length > 0 ? 0 : -1;
  const preferred = preferredIndex >= 0 ? detail.sellers[preferredIndex] : null;
  const price = preferred?.price ?? detail.price ?? null;
  const originalPrice =
    preferred?.originalPrice != null && price != null && preferred.originalPrice > price
      ? preferred.originalPrice
      : null;
  const currency = preferred?.currency || detail.currency || 'USD';

  return {
    provider: 'SerpAPI',
    title: detail.title,
    description: detail.description,
    brand: detail.brand,
    url: overrides.url ?? preferred?.link ?? detail.url,
    image: detail.images[0] ?? null,
    retailer: preferred?.name ?? null,
    currentPrice: price != null ? price.toFixed(2) : null,
    originalPrice: originalPrice != null ? originalPrice.toFixed(2) : null,
    currency,
    images: detail.images,
    sellers: detail.sellers.map((seller, index): ProductEnrichmentSeller => ({
      id: String(index + 1),
      name: seller.name,
      logo: seller.logo ?? '',
      price: seller.price != null ? seller.price.toFixed(2) : '',
      shipping: seller.shipping ?? '',
      tax: '',
      coupon: '',
      promoCode: '',
      url: seller.link ?? '',
      availability: seller.availability ?? 'Unknown',
      notes: seller.title ?? '',
      lastChecked: new Date().toISOString(),
      isPreferred: index === preferredIndex,
      isVerified: true,
    })),
    specs: detail.attributes.map((attribute, index): ProductEnrichmentSpec => ({
      id: String(index + 1),
      key: attribute.name,
      value: attribute.value,
      unit: '',
    })),
    priceHistory: detail.priceHistory,
    rating: detail.rating,
    reviewCount: detail.reviewCount,
    priceRange: detail.priceRange,
    serpapiProductId: overrides.productId ?? detail.productId,
    serpapiPageToken: overrides.pageToken ?? detail.pageToken,
  };
}

/**
 * Keep the exact product read from the saved URL, and add Google Shopping
 * sellers, specifications and price history when a match exists. Google data
 * must not replace the product's title, image, price or URL.
 */
export function mergeUrlWithSerpapiEnrichment(
  data: UrlEnrichmentInput,
  detail: ProductDetail,
  overrides: {
    productId?: string | null;
    pageToken?: string | null;
  } = {}
): ProductEnrichment {
  const urlDraft = buildUrlEnrichment(data);
  const serpapiDraft = buildProductEnrichment(detail, overrides);

  return {
    ...urlDraft,
    provider: 'SerpAPI',
    description: data.description ?? serpapiDraft.description,
    brand: data.brand ?? serpapiDraft.brand,
    image: urlDraft.image ?? serpapiDraft.image,
    images: urlDraft.images.length > 0 ? urlDraft.images : serpapiDraft.images,
    retailer: data.retailer ?? serpapiDraft.retailer,
    currentPrice: urlDraft.currentPrice ?? serpapiDraft.currentPrice,
    currency: data.currency || serpapiDraft.currency,
    originalPrice: serpapiDraft.originalPrice,
    sellers: serpapiDraft.sellers,
    specs: serpapiDraft.specs,
    priceHistory: serpapiDraft.priceHistory,
    rating: serpapiDraft.rating,
    reviewCount: serpapiDraft.reviewCount,
    priceRange: serpapiDraft.priceRange,
    serpapiProductId: serpapiDraft.serpapiProductId,
    serpapiPageToken: serpapiDraft.serpapiPageToken,
  };
}

/**
 * Build up to two Google Shopping queries for a saved product: the full name,
 * then a shorter version with marketing and retailer suffixes removed. The
 * saved URL is deliberately not used, so products from non-Google stores can
 * still be matched by name.
 */
export function buildEnrichmentQueries(target: EnrichmentTarget): string[] {
  const queries = [
    searchQuery(target.title, target.brand),
    searchQuery(shortTitle(target.title), target.brand),
  ];
  const seen = new Set<string>();

  return queries
    .map((query) => query.replace(/\s+/g, ' ').trim().slice(0, 200))
    .filter((query) => {
      if (!query || seen.has(query)) return false;
      seen.add(query);
      return true;
    })
    .slice(0, 2);
}

function searchQuery(title: string, brand: string | null): string {
  const cleanTitle = title.trim();
  const cleanBrand = brand?.trim();
  if (!cleanBrand || cleanTitle.toLowerCase().includes(cleanBrand.toLowerCase())) {
    return cleanTitle;
  }
  return `${cleanBrand} ${cleanTitle}`.trim();
}

const MAX_SHORT_TITLE_WORDS = 12;
const RETAILER_SUFFIX =
  /\s+-\s+(?:amazon|best buy|b&h photo(?: video)?|costco|crutchfield|ebay|etsy|home depot|lowes|micro center|newegg|new egg|official site|shop|target|walmart)\b.*$/i;

function shortTitle(title: string): string {
  return title
    .replace(/\s*[|–—]\s*.*$/, '')
    .replace(RETAILER_SUFFIX, '')
    .replace(/^(?:buy|new|open box|refurbished|shop|used)\s+/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, MAX_SHORT_TITLE_WORDS)
    .join(' ');
}

// Extra model markers make a listing a different variant, even when every
// word in the saved title also appears in the candidate title.
const VARIANT_MARKERS = new Set([
  'air',
  'fe',
  'lite',
  'max',
  'mini',
  'oc',
  'plus',
  'pro',
  'se',
  'super',
  'ti',
  'ultra',
  'xl',
]);

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'by',
  'for',
  'from',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

function normalizeTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function tokenSet(value: string | null | undefined): Set<string> {
  if (!value) return new Set();
  return new Set(
    normalizeTitle(value)
      .split(' ')
      .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
  );
}

function hostname(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * A shared title is not enough when the model numbers differ. Every number in
 * the saved title must also appear in the candidate title (extra capacities
 * such as 16GB are allowed).
 */
function hasCompatibleNumbers(target: string, candidate: string): boolean {
  const targetNumbers = numberSet(target);
  if (targetNumbers.size === 0) return true;
  const candidateNumbers = numberSet(candidate);
  for (const value of targetNumbers) {
    if (!candidateNumbers.has(value)) return false;
  }
  return true;
}

function numberSet(value: string): Set<string> {
  return new Set(value.match(/\d+(?:\.\d+)?/g) ?? []);
}
