import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentUser } from '@/lib/auth';
import { getProviderManager } from '@/lib/providers';
import { GET } from '@/app/api/products/lookup/route';

vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: () => ({ allowed: true, retryAfterSeconds: 0 }),
}));
vi.mock('@/lib/providers', () => ({ getProviderManager: vi.fn() }));

function request(query: string) {
  return new Request(`http://derlist.test/api/products/lookup?q=${encodeURIComponent(query)}`);
}

function shoppingProduct() {
  return {
    productId: 'PRODUCT_1',
    pageToken: null,
    title: 'Sony WH-1000XM5',
    url: 'https://shop.example.com/sony',
    image: null,
    images: [],
    price: 328,
    oldPrice: null,
    currency: 'USD',
    retailer: 'Example',
    rating: null,
    reviewCount: null,
    snippet: null,
    tag: null,
  };
}

function mockSearchProducts(searchProducts: ReturnType<typeof vi.fn>) {
  vi.mocked(getProviderManager).mockReturnValue({
    getSearchProviders: vi.fn().mockResolvedValue([{ id: 'serpapi', searchProducts }]),
  } as never);
}

describe('GET /api/products/lookup source order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user-1' } as never);
    process.env.SEARCHOS_URL = 'http://searchos.test:8000';
    process.env.SEARCHOS_API_KEY = 'searchos-key';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.SEARCHOS_URL;
    delete process.env.SEARCHOS_API_KEY;
  });

  it('queries Google Shopping first and skips SearchOS when products exist', async () => {
    const searchProducts = vi.fn().mockResolvedValue([shoppingProduct()]);
    mockSearchProducts(searchProducts);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(request('sony wh-1000xm5'));
    const body = await response.json();

    expect(searchProducts).toHaveBeenCalledWith('sony wh-1000xm5', { maxResults: 12 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body.products).toHaveLength(1);
    expect(body.webResults).toEqual([]);
    expect(body.providers).toEqual(['serpapi']);
  });

  it('falls back to SearchOS only when Google Shopping returns no products', async () => {
    const searchProducts = vi.fn().mockResolvedValue([]);
    mockSearchProducts(searchProducts);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe('/v1/search');
      expect(url.searchParams.get('language')).toBe('en');
      expect(url.searchParams.get('country')).toBe('us');
      return new Response(
        JSON.stringify({
          query: 'sony wh-1000xm5',
          results: [
            {
              title: 'Sony WH-1000XM5 product page',
              url: 'https://shop.example.com/sony',
              domain: 'shop.example.com',
            },
          ],
          providers: ['web'],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(request('sony wh-1000xm5'));
    const body = await response.json();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body.products).toEqual([]);
    expect(body.webResults).toHaveLength(1);
    expect(body.providers).toEqual(['searchos', 'web', 'serpapi']);
  });
});
