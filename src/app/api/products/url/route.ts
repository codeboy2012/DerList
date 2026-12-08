import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { universalImport } from '@/lib/importers';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * POST /api/products/url
 *
 * Deterministic product URL import. The importers read the page (Amazon,
 * Best Buy, Newegg, PCPartPicker, or generic metadata) and return one draft
 * for the normal ProductEditor review.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const rate = checkRateLimit(`url-import:${user.id}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: 'Too many URL imports. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: { url?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (!url || url.length > 2048 || !/^https?:\/\//i.test(url)) {
    return NextResponse.json(
      { success: false, error: 'Enter a product URL that starts with http:// or https://.' },
      { status: 400 }
    );
  }

  try {
    const result = await universalImport(url);
    const draft = result.drafts[0];

    if (!draft || !draft.title?.trim() || /^https?:\/\//i.test(draft.title)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Could not read a product title from this URL. Paste the product page URL, or add it manually.',
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      draft: {
        title: draft.title,
        description: draft.description,
        url: draft.url ?? url,
        image: draft.image,
        brand: draft.brand,
        retailer: draft.retailer,
        currentPrice: draft.currentPrice,
        originalPrice: draft.originalPrice,
        currency: draft.currency ?? 'USD',
        dealInfo: draft.dealInfo,
        category: draft.category,
        sku: draft.sku,
        asin: draft.asin,
        upc: draft.upc,
        mpn: draft.mpn,
      },
    });
  } catch (error) {
    console.error(
      'Product URL import failed:',
      JSON.stringify({
        name: error instanceof Error ? error.name : 'Error',
        message: error instanceof Error ? error.message : String(error),
      })
    );
    return NextResponse.json(
      { success: false, error: 'Could not read this product page. Try again or add it manually.' },
      { status: 502 }
    );
  }
}
