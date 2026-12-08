import { beforeEach, describe, expect, it, vi } from 'vitest';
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

function mockProviders({
  searchProducts = vi.fn().mockResolvedValue([]),
  webSearch = vi.fn().mockResolvedValue([]),
}: {
  searchProducts?: ReturnType<typeof vi.fn>;
  webSearch?: ReturnType<typeof vi.fn>;
} = {}) {
  vi.mocked(getProviderManager).mockReturnValue({
    getSearchProviders: vi.fn().mockResolvedValue([
      { id: 'serpapi', searchProducts },
      { id: 'brave', webSearch },
    ]),
  } as never);
  return { searchProducts, webSearch };
}

describe('GET /api/products/lookup source order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user-1' } as never);
  });

  it('queries Google Shopping first and skips web discovery when products exist', async () => {
    const { searchProducts, webSearch } = mockProviders({
      searchProducts: vi.fn().mockResolvedValue([shoppingProduct()]),
    });

    const response = await GET(request('sony wh-1000xm5'));
    const body = await response.json();

    expect(searchProducts).toHaveBeenCalledWith('sony wh-1000xm5', { maxResults: 12 });
    expect(webSearch).not.toHaveBeenCalled();
    expect(body.products).toHaveLength(1);
    expect(body.webResults).toEqual([]);
    expect(body.providers).toEqual(['serpapi']);
  });

  it('falls back to Brave only when Google Shopping returns no products', async () => {
    const { searchProducts, webSearch } = mockProviders({
      searchProducts: vi.fn().mockResolvedValue([]),
      webSearch: vi.fn().mockResolvedValue([
        {
          title: 'Sony WH-1000XM5 product page',
          url: 'https://shop.example.com/sony',
          description: 'Product page',
        },
      ]),
    });

    const response = await GET(request('sony wh-1000xm5'));
    const body = await response.json();

    expect(searchProducts).toHaveBeenCalledTimes(1);
    expect(webSearch).toHaveBeenCalledWith('sony wh-1000xm5', { count: 12 });
    expect(body.products).toEqual([]);
    expect(body.webResults).toHaveLength(1);
    expect(body.providers).toEqual(['brave', 'serpapi']);
  });

  it('returns no results when neither SerpAPI nor Brave finds anything', async () => {
    const { searchProducts, webSearch } = mockProviders();

    const response = await GET(request('sony wh-1000xm5'));
    const body = await response.json();

    expect(searchProducts).toHaveBeenCalledTimes(1);
    expect(webSearch).toHaveBeenCalledTimes(1);
    expect(body.success).toBe(false);
    expect(body.webResults).toEqual([]);
    expect(body.products).toEqual([]);
  });
});
