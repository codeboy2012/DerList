import { htmlToText } from '@/lib/html/text';
import type { ExtractionResult, RetailerDetails, RetailerParser } from '../engine/types';

const TARGET_REDSKY_ENDPOINT = 'https://redsky.target.com/redsky_aggregations/v1/web/pdp_client_v1';

// Public web key that Target embeds in product pages. The page value is preferred.
const TARGET_REDSKY_API_KEY = '9f36aeafbe60771e321a7cc95a78140772ab3e96';
// Used only when the page does not expose the selected store.
const TARGET_DEFAULT_STORE_ID = '2358';
const TARGET_REDSKY_TIMEOUT_MS = 5000;
const TARGET_PRICE_MODULE_MAX_CHARS = 6000;
const TARGET_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

interface TargetRedSkyResponse {
  data?: {
    product?: {
      price?: {
        current_retail?: unknown;
        formatted_current_price?: unknown;
      };
      variation_hierarchy?: Array<{
        tcin?: unknown;
        availability?: Record<string, unknown>;
      }>;
    };
  };
}

const MODULE_PRICE_PATTERN =
  /data-test=["']text-quill-insert-0["'][^>]*>\s*\$([0-9,]+\.\d{2})(?!\s*(?:off|%|\/mo))/i;

// Kept for pages that still use the previous price test ids.
const LEGACY_PRICE_PATTERNS = [
  /data-test=["']product-price["'][^>]*>\s*\$([0-9,]+(?:\.\d{1,2})?)/i,
  /data-test=["']current-price["'][^>]*>\s*\$([0-9,]+(?:\.\d{1,2})?)/i,
];

export const targetParser: RetailerParser = {
  name: 'Target',
  domains: ['target.com'],
  extract(html: string, url: string): ExtractionResult {
    const result: ExtractionResult = {
      title: null,
      description: null,
      price: null,
      currency: null,
      image: null,
      gallery: [],
      brand: null,
      sku: null,
      mpn: null,
      gtin: null,
      inStock: null,
      availability: null,
      confidence: 0,
      source: 'target-parser',
    };

    const titleMatch = html.match(/data-test=["']product-title["'][^>]*>([\s\S]*?)<\/[^>]+>/i);
    if (titleMatch) result.title = htmlToText(titleMatch[1]);

    const price = extractRenderedPrice(html);
    if (price !== null) {
      result.price = price;
      result.currency = 'USD';
    }

    const imgMatch = html.match(
      /data-test=["']image-gallery-item-0["'][^>]*>[\s\S]*?<img[^>]*src=["']([^"']+)["']/i
    );
    if (imgMatch) result.image = imgMatch[1];

    // Brand — the related-links module names the product's brand.
    const brandMatch = html.match(
      /data-test=["']shopAllBrandLink["'][^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i
    );
    if (brandMatch) {
      const brand = htmlToText(brandMatch[1])
        .replace(/^shop all\s+/i, '')
        .trim();
      if (brand) result.brand = brand;
    }

    // Target's product ID is the TCIN in the URL (A-<tcin>), with the page
    // value as a fallback for links that use a different URL shape.
    const tcin = extractTcin(url) ?? extractTcinFromHtml(html);
    if (tcin) result.sku = tcin;

    let conf = 0;
    if (result.title) conf += 25;
    if (result.price) conf += 35;
    if (result.image) conf += 20;
    if (result.brand) conf += 10;
    result.confidence = conf;
    return result;
  },

  async resolveDetails(html: string, url: string): Promise<RetailerDetails | null> {
    const tcin = extractTcin(url);
    if (!tcin) return null;

    const params = new URLSearchParams({
      key: extractApiKey(html),
      tcin,
      pricing_store_id: extractStoreId(html) ?? TARGET_DEFAULT_STORE_ID,
      channel: 'WEB',
      page: `/p/A-${tcin}`,
    });
    const visitorId = extractVisitorId(html);
    if (visitorId) params.set('visitor_id', visitorId);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TARGET_REDSKY_TIMEOUT_MS);

    try {
      const response = await fetch(`${TARGET_REDSKY_ENDPOINT}?${params.toString()}`, {
        headers: {
          Accept: 'application/json',
          'User-Agent': TARGET_USER_AGENT,
          Referer: `https://www.target.com/p/A-${tcin}`,
        },
        signal: controller.signal,
      });

      if (!response.ok) return null;

      const payload = (await response.json()) as TargetRedSkyResponse;
      const price = payload.data?.product?.price;
      const value =
        readApiPrice(price?.current_retail) ?? readApiPrice(price?.formatted_current_price);
      if (value === null) return null;

      return {
        price: value,
        currency: 'USD',
        source: 'target-redsky',
        confidence: 35,
        ...readRedSkyAvailability(payload.data?.product, tcin),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  },
};

function extractRenderedPrice(html: string): number | null {
  const priceModule = extractPriceModule(html);

  if (priceModule) {
    const match = priceModule.match(MODULE_PRICE_PATTERN);
    if (match) {
      const price = parsePrice(match[1]);
      if (price !== null) return price;
    }

    for (const pattern of LEGACY_PRICE_PATTERNS) {
      const legacyMatch = priceModule.match(pattern);
      if (!legacyMatch) continue;

      const price = parsePrice(legacyMatch[1]);
      if (price !== null) return price;
    }

    return null;
  }

  for (const pattern of LEGACY_PRICE_PATTERNS) {
    const match = html.match(pattern);
    if (!match) continue;

    const price = parsePrice(match[1]);
    if (price !== null) return price;
  }

  return null;
}

/**
 * Keep price matching inside the product-detail price module. A page can show
 * unrelated prices in a recommendation module after the price block.
 */
function extractPriceModule(html: string): string | null {
  const anchor = /data-test=["'](?:module-product-detail-price-v2|price-cdui)["']/i.exec(html);
  if (!anchor) return null;

  const rest = html.slice(anchor.index, anchor.index + TARGET_PRICE_MODULE_MAX_CHARS);
  const boundary = rest.search(/data-module-type=|data-test=["']module-(?!product-detail-price)/i);
  return boundary === -1 ? rest : rest.slice(0, boundary);
}

function parsePrice(value: string): number | null {
  const price = Number.parseFloat(value.replace(/,/g, ''));
  return Number.isFinite(price) && price > 0 ? price : null;
}

function readApiPrice(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value !== 'string') return null;

  // A formatted range such as "$129.99 - $179.00" must not become
  // "129.99179" when every non-numeric character is removed.
  const firstAmount = value.match(/[0-9][0-9,]*(?:\.[0-9]{1,2})?/);
  if (!firstAmount) return null;
  return parsePrice(firstAmount[0]);
}

/** Only product URLs are eligible for the price fallback. */
function extractTcin(url: string): string | null {
  return url.match(/\/A-(\d{5,})(?:[/?#]|$)/i)?.[1] ?? null;
}

function extractTcinFromHtml(html: string): string | null {
  return html.match(/"tcin"\s*:\s*"(\d{5,})"/i)?.[1] ?? null;
}

function readRedSkyAvailability(
  product: unknown,
  tcin: string
): { inStock: boolean | null; availability: string | null } {
  if (!product || typeof product !== 'object') return { inStock: null, availability: null };

  const hierarchy = (product as Record<string, unknown>).variation_hierarchy;
  if (!Array.isArray(hierarchy)) return { inStock: null, availability: null };

  const variations = hierarchy.filter(
    (variation): variation is Record<string, unknown> =>
      Boolean(variation) && typeof variation === 'object'
  );
  if (variations.length === 0) return { inStock: null, availability: null };

  const selected = variations.find((variation) => String(variation.tcin) === tcin) ?? variations[0];
  const availability = selected.availability;
  if (!availability || typeof availability !== 'object') {
    return { inStock: null, availability: null };
  }

  // A product is sold out only when Target's own sold-out flag says so. The
  // individual channel flags can all be false while the item remains listed.
  const soldOut = (availability as Record<string, unknown>).is_sold_out;
  if (typeof soldOut !== 'boolean') return { inStock: null, availability: null };

  return {
    inStock: !soldOut,
    availability: soldOut ? 'OutOfStock' : 'InStock',
  };
}

function extractApiKey(html: string): string {
  const fromPage =
    html.match(/\\?"apiKeyProduction\\?":\\?"([a-f0-9]{32,})\\?"/i)?.[1] ??
    html.match(/\\?"apiKey\\?":\\?"([a-f0-9]{32,})\\?"/i)?.[1];
  return fromPage ?? TARGET_REDSKY_API_KEY;
}

function extractVisitorId(html: string): string | null {
  return html.match(/\\?"visitorId\\?":\\?"([A-Za-z0-9-]{8,})\\?"/i)?.[1] ?? null;
}

function extractStoreId(html: string): string | null {
  return (
    html.match(
      /\\?"serverLocationVariables\\?":\s*\{[\s\S]{0,1000}?\\?"store_id\\?":\\?"(\d{2,5})\\?"/i
    )?.[1] ??
    html.match(/\\?"primaryStore\\?":\s*\{\s*\\?"id\\?":\\?"(\d{2,5})\\?"/i)?.[1] ??
    null
  );
}
