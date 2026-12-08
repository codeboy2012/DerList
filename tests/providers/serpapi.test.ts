import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSerpApiProvider } from '@/lib/providers/serpapi';
import detailFixture from '../fixtures/serpapi/product-detail.json';

function mockDetailResponse(body: unknown = detailFixture) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    })
  );
  return calls;
}

function provider() {
  return createSerpApiProvider({ apiKey: 'test-key' })!;
}

describe('SerpAPI Google Shopping search', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('searches Google Shopping in Ohio with an English/US locale', async () => {
    const calls = mockDetailResponse({ shopping_results: [] });

    await provider().searchProducts('sony wh-1000xm5');

    const request = new URL(calls[0]);
    expect(request.searchParams.get('engine')).toBe('google_shopping');
    expect(request.searchParams.get('location')).toBe('Ohio, United States');
    expect(request.searchParams.get('hl')).toBe('en');
    expect(request.searchParams.get('gl')).toBe('us');
  });

  it('does not turn organic web pages into products', async () => {
    mockDetailResponse({
      organic_results: [{ title: 'A review', link: 'https://example.com/review' }],
    });

    await expect(provider().searchProducts('sony wh-1000xm5')).resolves.toEqual([]);
  });
});

describe('SerpAPI product detail', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('requests the Google Product endpoint and normalizes every seller', async () => {
    const calls = mockDetailResponse();

    const detail = await provider().getProductDetail({ productId: 'PRODUCT_123' });

    const request = new URL(calls[0]);
    expect(request.searchParams.get('engine')).toBe('google_product');
    expect(request.searchParams.get('product_id')).toBe('PRODUCT_123');
    expect(request.searchParams.get('offer_view')).toBe('1');

    expect(detail.sellers.map((seller) => seller.name)).toEqual(['Amazon', 'Best Buy', 'Walmart']);
    expect(detail.sellers[0]).toMatchObject({
      price: 328,
      currency: 'USD',
      shipping: 'Free shipping',
      total: 328,
      availability: 'In stock',
      link: 'https://www.amazon.com/dp/B09XS7JWHH',
    });
    expect(detail.sellers[1]).toMatchObject({
      price: 349,
      currency: 'USD',
      availability: 'In stock online',
    });
    expect(detail.sellers[2]).toMatchObject({
      price: 399.99,
      currency: 'USD',
      availability: 'Sold out',
      link: 'https://walmart.com/ip/sony-wh-1000xm5/123456789',
      logo: 'https://logo.clearbit.com/walmart.com',
    });

    // The cheapest seller becomes the headline price and product URL.
    expect(detail.price).toBe(328);
    expect(detail.url).toBe('https://www.amazon.com/dp/B09XS7JWHH');
  });

  it('builds a de-duplicated absolute gallery from thumbnails, reviews and variants', async () => {
    mockDetailResponse();

    const detail = await provider().getProductDetail({ productId: 'PRODUCT_123' });

    expect(detail.images).toEqual([
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:headphones-front',
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:headphones-side',
      'https://images.example.com/reviews/headphones-1.jpg',
      'https://encrypted-tbn0.gstatic.com/images?q=tbn:headphones-black',
    ]);
  });

  it('merges every store price history in date order', async () => {
    mockDetailResponse();

    const detail = await provider().getProductDetail({ productId: 'PRODUCT_123' });

    expect(detail.priceHistoryAvailable).toBe(true);
    expect(detail.priceHistory).toEqual([
      { date: '2026-09-15', price: 399.99, seller: 'Best Buy' },
      { date: '2026-11-02', price: 349.99, seller: 'Amazon' },
      { date: '2026-11-20', price: 349, seller: 'Best Buy' },
      { date: '2026-12-01', price: 328, seller: 'Amazon' },
    ]);
  });

  it('reports price history as unavailable when Google has no series', async () => {
    const withoutHistory = structuredClone(detailFixture);
    withoutHistory.product_results.price_insights.price_history = false;
    mockDetailResponse(withoutHistory);

    const detail = await provider().getProductDetail({ productId: 'PRODUCT_123' });

    expect(detail.priceHistory).toEqual([]);
    expect(detail.priceHistoryAvailable).toBe(false);
  });
});
