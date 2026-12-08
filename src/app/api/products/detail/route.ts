import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import type { ProductDetailResponse } from '@/lib/products/lookup-types';
import { getProviderManager } from '@/lib/providers';
import type { SerpApiProvider } from '@/lib/providers/serpapi';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/products/detail?productId=<id>&pageToken=<token>
 *
 * SerpAPI product detail: Google Immersive Product supplies the richer
 * gallery, variants and paginated seller list, while Google Product supplies
 * Google's price history when available. The SerpAPI key stays server-side.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const productId = params.get('productId')?.trim() ?? '';
  const pageToken = params.get('pageToken')?.trim() ?? '';

  if ((!productId && !pageToken) || productId.length > 512 || pageToken.length > 4096) {
    return NextResponse.json(
      {
        success: false,
        code: 'invalid_request',
        error: 'A product id or page token is required.',
      } satisfies ProductDetailResponse,
      { status: 400 }
    );
  }

  const rate = checkRateLimit(`product-detail:${user.id}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: 'Too many product detail requests. Try again shortly.' },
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
        error: 'Connect SerpAPI in Settings → Providers to pull seller data and price history.',
      } satisfies ProductDetailResponse,
      { status: 503 }
    );
  }

  try {
    const detail = await serpapi.getProductDetail({
      productId: productId || null,
      pageToken: pageToken || null,
    });

    return NextResponse.json({ success: true, detail } satisfies ProductDetailResponse, {
      headers: { 'Cache-Control': 'private, max-age=300' },
    });
  } catch (error) {
    console.warn(
      '[products/detail] SerpAPI product detail failed:',
      error instanceof Error ? error.message : 'unknown error'
    );
    return NextResponse.json(
      {
        success: false,
        error: 'SerpAPI could not load this product. Try another result.',
      } satisfies ProductDetailResponse,
      { status: 502 }
    );
  }
}
