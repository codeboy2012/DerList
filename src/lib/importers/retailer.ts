/**
 * Retailer Importer Factory
 *
 * Builds a small importer for one retailer. Detection is a strict hostname
 * check; extraction reuses the shared product pipeline so every retailer gets
 * the same JSON-LD, Open Graph and parser coverage.
 */

import { importProductFromUrl } from '@/lib/products';
import { isUrlOnDomain } from '@/lib/security/url';
import type { DetectResult, Importer, ImportResult } from './types';

export interface RetailerImporterOptions {
  /** Stable importer id, for example "walmart". */
  id: string;
  /** Display name, for example "Walmart". */
  name: string;
  /** Retailer name stored on the product draft. */
  retailer: string;
  /** Domains this importer owns, without "www.". */
  domains: readonly string[];
  /** Detection confidence. Defaults to 90. */
  confidence?: number;
}

/** Lowest draft confidence for a page read from a known retailer domain. */
const MIN_DATA_CONFIDENCE = 85;

/**
 * Create a retailer importer that reads the product page through the shared
 * extraction pipeline.
 */
export function createRetailerImporter({
  id,
  name,
  retailer,
  domains,
  confidence = 90,
}: RetailerImporterOptions): Importer {
  return {
    id,
    name,

    detect(input: string): DetectResult {
      const trimmed = input.trim();
      if (domains.some((domain) => isUrlOnDomain(trimmed, domain))) {
        return { match: true, confidence };
      }
      return { match: false, confidence: 0 };
    },

    async extract(input: string): Promise<ImportResult> {
      const url = input.trim();

      let result: Awaited<ReturnType<typeof importProductFromUrl>>;
      try {
        result = await importProductFromUrl(url);
      } catch {
        return { drafts: [], isBatch: false };
      }

      if (!result.success) {
        return { drafts: [], isBatch: false };
      }

      const data = result.data;

      // The shared pipeline uses "Unknown Product" when it cannot read a
      // title. A known domain must not turn that placeholder into a saved
      // product, so return nothing and let the user add it manually.
      if (!data.title || /^unknown product$/i.test(data.title.trim())) {
        return { drafts: [], isBatch: false };
      }

      return {
        drafts: [
          {
            title: data.title,
            description: data.description ?? undefined,
            url: data.canonicalUrl,
            image: data.image ?? undefined,
            brand: data.brand ?? undefined,
            retailer: data.retailer ?? retailer,
            currentPrice: data.currentPrice ?? undefined,
            currency: data.currency,
            sku: data.sku ?? undefined,
            mpn: data.mpn ?? undefined,
            gtin: data.gtin ?? undefined,
            source: 'import',
            confidence: Math.max(data.confidence, MIN_DATA_CONFIDENCE),
          },
        ],
        isBatch: false,
      };
    },
  };
}
