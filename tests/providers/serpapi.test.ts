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

function mockDetailSequence(handler: (url: URL, index: number) => unknown) {
  const calls: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      calls.push(url);
      return new Response(JSON.stringify(handler(url, calls.length - 1)), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    })
  );
  return calls;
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

  it('can keep marketplace rows for saved-product enrichment', async () => {
    mockDetailResponse({
      shopping_results: [
        {
          title: 'Sony WH-1000XM5 (open box)',
          source: 'eBay - crutchfield_electronics',
          product_link: 'https://www.ebay.com/itm/123',
          extracted_price: 199,
        },
      ],
    });

    const products = await provider().searchProducts('sony wh-1000xm5', {
      allowMarketplaceResults: true,
    });

    expect(products).toHaveLength(1);
    expect(products[0]?.retailer).toBe('eBay - crutchfield_electronics');
  });

  it('only returns offers from real stores', async () => {
    mockDetailResponse({
      shopping_results: [
        {
          title: 'Sony WH-1000XM5',
          source: 'Best Buy',
          product_link: 'https://www.bestbuy.com/site/sony-wh-1000xm5/123',
          extracted_price: 249.99,
        },
        {
          title: 'Sony WH-1000XM5 (open box)',
          source: 'eBay - crutchfield_electronics',
          product_link: 'https://www.ebay.com/itm/123',
          extracted_price: 199,
        },
      ],
    });

    const products = await provider().searchProducts('sony wh-1000xm5');

    expect(products).toHaveLength(1);
    expect(products[0]?.retailer).toBe('Best Buy');
  });
});

describe('SerpAPI immersive product detail', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('merges immersive stores with Google Product price history', async () => {
    const immersive = structuredClone(detailFixture) as unknown as {
      product_results: Record<string, unknown>;
    };
    delete immersive.product_results.price_insights;
    immersive.product_results.thumbnails = ['https://images.example.com/immersive-front.jpg'];
    immersive.product_results.stores = [
      {
        name: 'Amazon',
        link: 'https://www.amazon.com/dp/B09XS7JWHH',
        title: 'Sony WH-1000XM5 Wireless Headphones',
        price: '$320.00',
        extracted_price: 320,
      },
      {
        name: 'Target',
        link: 'https://www.target.com/p/sony-wh-1000xm5/-/A-123',
        title: 'Sony WH-1000XM5',
        price: '$339.99',
        extracted_price: 339.99,
      },
    ];
    immersive.product_results.stores_next_page_token = 'stores-page-2';

    const calls = mockDetailSequence((url) => {
      if (url.searchParams.get('engine') === 'google_immersive_product') {
        if (url.searchParams.get('next_page_token') === 'stores-page-2') {
          return {
            product_results: {
              stores: [
                {
                  name: 'Target',
                  link: 'https://www.target.com/p/sony-wh-1000xm5/-/A-123',
                  price: '$339.99',
                },
                {
                  name: 'B&H Photo',
                  link: 'https://www.bhphotovideo.com/c/product/123',
                  price: '$329.00',
                },
              ],
            },
          };
        }
        return immersive;
      }
      return detailFixture;
    });

    const detail = await provider().getProductDetail({
      productId: 'PRODUCT_123',
      pageToken: 'TOKEN',
    });

    expect(calls).toHaveLength(3);
    expect(calls[0]?.searchParams.get('engine')).toBe('google_immersive_product');
    expect(calls[0]?.searchParams.get('page_token')).toBe('TOKEN');
    expect(calls[0]?.searchParams.get('more_stores')).toBe('true');
    expect(calls[1]?.searchParams.get('engine')).toBe('google_product');
    expect(calls[1]?.searchParams.get('product_id')).toBe('PRODUCT_123');
    expect(calls[1]?.searchParams.get('offer_view')).toBe('1');
    expect(calls[2]?.searchParams.get('next_page_token')).toBe('stores-page-2');

    expect(detail.sellers.map((seller) => seller.name)).toEqual([
      'Amazon',
      'B&H Photo',
      'Target',
      'Best Buy',
      'Walmart',
    ]);
    expect(detail.priceHistoryAvailable).toBe(true);
    expect(detail.priceHistory).toHaveLength(4);
    expect(detail.images).toContain('https://images.example.com/immersive-front.jpg');
  });

  it('uses immersive stores when only a page token is available', async () => {
    const calls = mockDetailSequence((url) => {
      if (url.searchParams.get('next_page_token') === 'stores-page-2') {
        return {
          product_results: {
            stores: [
              {
                name: 'B&H Photo',
                link: 'https://www.bhphotovideo.com/c/product/123',
                price: '$329.00',
              },
            ],
          },
        };
      }
      return {
        product_results: {
          title: 'Sony WH-1000XM5',
          thumbnails: ['https://images.example.com/immersive-front.jpg'],
          stores: [
            {
              name: 'Target',
              link: 'https://www.target.com/p/sony-wh-1000xm5/-/A-123',
              price: '$339.99',
            },
          ],
          stores_next_page_token: 'stores-page-2',
        },
      };
    });

    const detail = await provider().getProductDetail({ pageToken: 'TOKEN' });

    expect(calls).toHaveLength(2);
    expect(
      calls.every((url) => url.searchParams.get('engine') === 'google_immersive_product')
    ).toBe(true);
    expect(detail.sellers.map((seller) => seller.name)).toEqual(['B&H Photo', 'Target']);
    expect(detail.priceHistoryAvailable).toBe(false);
    expect(detail.priceHistory).toEqual([]);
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
      originalPrice: 399.99,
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
    expect(detail.description).toBe(
      'Industry-leading noise cancellation with two processors and eight microphones.'
    );
    expect(detail.ratings).toEqual([
      { stars: 5, count: 1200 },
      { stars: 4, count: 180 },
      { stars: 1, count: 52 },
    ]);
    expect(detail.reviews).toHaveLength(2);
    expect(detail.reviews[0]).toMatchObject({
      title: 'Excellent sound',
      text: 'Clean bass and clear calls.',
      author: 'Alex',
      source: 'bestbuy.com',
      rating: 5,
      date: '2 months ago',
      link: 'https://www.bestbuy.com/review/1',
      avatar: 'https://lh3.googleusercontent.com/avatar-1',
      images: ['https://images.example.com/reviews/headphones-2.jpg'],
    });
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
