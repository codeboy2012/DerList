import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { importProductFromUrl, type ImportedProductData } from '@/lib/products';
import {
  buildEnrichmentQueries,
  buildProductEnrichment,
  buildUrlEnrichment,
  confirmProductMatch,
  mergeUrlWithSerpapiEnrichment,
  pickBestProduct,
  type EnrichmentTarget,
} from '@/lib/products/enrichment';
import type {
  LookupProduct,
  ProductDetail,
  ProductEnrichmentResponse,
  ProductMatchConfirmation,
} from '@/lib/products/lookup-types';
import { getProviderManager } from '@/lib/providers';
import type { SerpApiProvider } from '@/lib/providers/serpapi';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * POST /api/wishlists/items/[id]/enrich
 *
 * Fetch product data for a saved item. Products with a saved URL are read from
 * that exact page first; Google Shopping adds sellers and price history when it
 * has a match. Products without a readable URL fall back to a title search. The
 * response is a draft only: the editor merges it into its form so the user can
 * review the changes before saving.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const item = await prisma.wishlistItem.findFirst({
    where: { id, wishlist: { ownerId: user.id } },
    select: {
      id: true,
      title: true,
      brand: true,
      url: true,
      archived: true,
      metadata: true,
      product: { select: { title: true, brand: true, canonicalUrl: true } },
    },
  });
  if (!item) {
    return NextResponse.json(
      { success: false, error: 'Product not found.' } satisfies ProductEnrichmentResponse,
      { status: 404 }
    );
  }
  if (item.archived) {
    return NextResponse.json(
      {
        success: false,
        error: 'Restore this archived product before fetching its details.',
      } satisfies ProductEnrichmentResponse,
      { status: 409 }
    );
  }

  const rate = checkRateLimit(`item-enrich:${user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: 'Too many product detail requests. Try again shortly.',
      } satisfies ProductEnrichmentResponse,
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let serpapi: SerpApiProvider | undefined;
  try {
    const providers = await getProviderManager().getSearchProviders(user.id);
    serpapi = providers.find((provider) => provider.id === 'serpapi') as
      SerpApiProvider | undefined;
  } catch {
    serpapi = undefined;
  }

  if (!serpapi) {
    return NextResponse.json(
      {
        success: false,
        code: 'serpapi_required',
        error: 'Connect SerpAPI in Settings → Providers to fetch product details.',
      } satisfies ProductEnrichmentResponse,
      { status: 503 }
    );
  }

  const metadata = parseMetadataRecord(item.metadata);
  let productId = storedString(metadata.serpapiProductId, 512);
  let pageToken = storedString(metadata.serpapiPageToken, 4096);
  let detail: ProductDetail | null = null;
  let matchConfirmation: ProductMatchConfirmation | null = null;

  if (productId || pageToken) {
    try {
      detail = await serpapi.getProductDetail({ productId, pageToken });
      matchConfirmation = {
        confirmed: true,
        method: 'stored',
        message: 'Same product confirmed by the saved SerpAPI reference.',
      };
    } catch (error) {
      console.warn(
        '[products/enrich] Stored SerpAPI product could not be refreshed:',
        error instanceof Error ? error.message : 'unknown error'
      );
    }
  }

  let matchedUrl: string | null = null;
  let urlProduct: ImportedProductData | null = null;
  if (!detail) {
    const savedUrl = item.url ?? item.product?.canonicalUrl ?? null;
    if (savedUrl) {
      try {
        const imported = await importProductFromUrl(savedUrl);
        if (
          imported.success &&
          imported.data.title.trim() &&
          imported.data.title !== 'Unknown Product' &&
          !/^https?:\/\//i.test(imported.data.title)
        ) {
          urlProduct = imported.data;
        }
      } catch (error) {
        console.warn(
          '[products/enrich] Saved URL could not be read:',
          error instanceof Error ? error.message : 'unknown error'
        );
      }
    }

    const target: EnrichmentTarget = urlProduct
      ? {
          title: urlProduct.title,
          brand: urlProduct.brand,
          url: urlProduct.canonicalUrl,
        }
      : {
          title: item.title,
          brand: item.brand ?? item.product?.brand ?? null,
          url: savedUrl,
        };
    const queries: EnrichmentQuery[] = urlProduct
      ? buildUrlEnrichmentQueries(urlProduct)
      : buildEnrichmentQueries(target).map((query) => ({ query, method: 'title' }));
    matchedUrl = urlProduct?.canonicalUrl ?? null;

    try {
      let match: LookupProduct | null = null;
      let matchedMethod: 'gtin' | 'mpn' | 'title' = 'title';
      for (const entry of queries) {
        const candidates = await serpapi.searchProducts(entry.query, {
          maxResults: 10,
          allowMarketplaceResults: true,
        });
        match = pickBestProduct(candidates, target);
        if (match?.productId || match?.pageToken) {
          matchedMethod = entry.method;
          break;
        }
      }

      if (!match || (!match.productId && !match.pageToken)) {
        if (urlProduct) {
          return NextResponse.json(
            {
              success: true,
              enrichment: buildUrlEnrichment(urlProduct),
              match: {
                confirmed: false,
                method: 'url-only',
                message:
                  'No Google Shopping match was found. Only the data from the saved URL was used.',
              },
            } satisfies ProductEnrichmentResponse,
            { headers: { 'Cache-Control': 'private, no-store' } }
          );
        }
        return NextResponse.json(
          {
            success: false,
            code: 'no_results',
            error: 'No matching Google Shopping product was found. Try a shorter product name.',
          } satisfies ProductEnrichmentResponse,
          { status: 422 }
        );
      }

      if (urlProduct) {
        const confirmation = confirmProductMatch(
          {
            title: urlProduct.title,
            brand: urlProduct.brand,
            url: urlProduct.canonicalUrl,
            gtin: urlProduct.gtin,
            mpn: urlProduct.mpn,
          },
          match,
          matchedMethod === 'title' ? null : matchedMethod
        );
        if (!confirmation.confirmed) {
          return NextResponse.json(
            { success: true, enrichment: buildUrlEnrichment(urlProduct), match: confirmation },
            { headers: { 'Cache-Control': 'private, no-store' } }
          );
        }
        matchConfirmation = confirmation;
      } else {
        matchConfirmation = {
          confirmed: false,
          method: 'name',
          message: 'Matched by product name. Review its sellers before saving.',
        };
      }

      productId = match.productId ?? productId;
      pageToken = match.pageToken ?? pageToken;
      if (!urlProduct) matchedUrl = match.url;
      detail = await serpapi.getProductDetail({ productId, pageToken });
    } catch (error) {
      console.warn(
        '[products/enrich] SerpAPI lookup failed:',
        error instanceof Error ? error.message : 'unknown error'
      );
      if (urlProduct) {
        return NextResponse.json(
          {
            success: true,
            enrichment: buildUrlEnrichment(urlProduct),
            match:
              matchConfirmation?.confirmed === true
                ? {
                    ...matchConfirmation,
                    message:
                      'Same product confirmed, but Google Shopping details could not be loaded. Only the saved URL data was used.',
                  }
                : {
                    confirmed: false,
                    method: 'url-only',
                    message:
                      'Google Shopping could not be reached. Only the data from the saved URL was used.',
                  },
          } satisfies ProductEnrichmentResponse,
          { headers: { 'Cache-Control': 'private, no-store' } }
        );
      }
      return NextResponse.json(
        {
          success: false,
          error: 'SerpAPI could not fetch this product. Try again shortly.',
        } satisfies ProductEnrichmentResponse,
        { status: 502 }
      );
    }
  }

  const enrichment = urlProduct
    ? mergeUrlWithSerpapiEnrichment(urlProduct, detail, {
        productId: detail.productId ?? productId,
        pageToken: detail.pageToken ?? pageToken,
      })
    : buildProductEnrichment(detail, {
        productId: detail.productId ?? productId,
        pageToken: detail.pageToken ?? pageToken,
        url: matchedUrl,
      });

  return NextResponse.json(
    {
      success: true,
      enrichment,
      ...(matchConfirmation ? { match: matchConfirmation } : {}),
    } satisfies ProductEnrichmentResponse,
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

type EnrichmentQuery = {
  query: string;
  method: 'gtin' | 'mpn' | 'title';
};

function buildUrlEnrichmentQueries(data: ImportedProductData): EnrichmentQuery[] {
  const brand = data.brand?.trim() ?? '';
  const gtin = data.gtin?.trim() ?? '';
  const mpn = data.mpn?.trim() ?? '';
  const identifier: EnrichmentQuery[] = gtin
    ? [{ query: gtin, method: 'gtin' }]
    : mpn && brand
      ? [{ query: `${brand} ${mpn}`.trim(), method: 'mpn' }]
      : [];
  const titleQueries: EnrichmentQuery[] = buildEnrichmentQueries({
    title: data.title,
    brand: data.brand,
    url: data.canonicalUrl,
  }).map((query) => ({ query, method: 'title' }));

  const seen = new Set<string>();
  return [...identifier, ...titleQueries]
    .filter((entry) => {
      if (!entry.query || seen.has(entry.query)) return false;
      seen.add(entry.query);
      return true;
    })
    .slice(0, 2);
}

function parseMetadataRecord(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function storedString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : null;
}
