import type {
  LookupProduct,
  ProductDetail,
  ProductEnrichment,
  ProductEnrichmentSeller,
  ProductEnrichmentSpec,
} from './lookup-types';

export interface EnrichmentTarget {
  title: string;
  brand: string | null;
  url: string | null;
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
 * Convert SerpAPI's detailed product response into the shape the full product
 * editor stores. The cheapest real store is the preferred seller, matching
 * Product Lookup and the public product experience.
 */
export function buildProductEnrichment(
  detail: ProductDetail,
  overrides: { productId?: string | null; pageToken?: string | null } = {}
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
    title: detail.title,
    description: detail.description,
    brand: detail.brand,
    url: preferred?.link ?? detail.url,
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
