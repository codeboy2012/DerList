import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { ProductDetail } from '@/lib/products/lookup-types';
import { getProviderManager } from '@/lib/providers';
import { POST } from '@/app/api/wishlists/items/[id]/enrich/route';

vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: () => ({ allowed: true, retryAfterSeconds: 0 }),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { wishlistItem: { findFirst: vi.fn() } },
}));
vi.mock('@/lib/providers', () => ({ getProviderManager: vi.fn() }));

const detail: ProductDetail = {
  productId: 'PRODUCT_1',
  pageToken: 'TOKEN_1',
  title: 'Sony WH-1000XM5',
  brand: 'Sony',
  description: 'Noise cancelling headphones.',
  rating: 4.7,
  reviewCount: 1234,
  price: 328,
  priceRange: '$328 - $399',
  currency: 'USD',
  images: ['https://img.test/one.jpg'],
  sellers: [
    {
      name: 'Best Buy',
      link: 'https://bestbuy.test/sony',
      title: 'Sony WH-1000XM5',
      price: 328,
      originalPrice: 399,
      currency: 'USD',
      shipping: 'Free',
      total: 328,
      availability: 'In stock',
      logo: null,
    },
  ],
  reviews: [],
  ratings: [],
  priceHistory: [],
  priceHistoryAvailable: false,
  attributes: [{ name: 'Battery life', value: '30 hours' }],
  url: 'https://bestbuy.test/sony',
};

function request() {
  return POST(
    new Request('http://derlist.test/api/wishlists/items/item-1/enrich', { method: 'POST' }),
    {
      params: Promise.resolve({ id: 'item-1' }),
    }
  );
}

function mockItem(
  metadata = '{}',
  overrides: Partial<{ title: string; brand: string | null; url: string | null }> = {}
) {
  vi.mocked(prisma.wishlistItem.findFirst).mockResolvedValue({
    id: 'item-1',
    title: 'Sony WH-1000XM5',
    brand: 'Sony',
    url: 'https://bestbuy.test/sony',
    archived: false,
    metadata,
    product: null,
    ...overrides,
  } as never);
}

function mockSerpapi(searchProducts = vi.fn().mockResolvedValue([])) {
  const getProductDetail = vi.fn().mockResolvedValue(detail);
  vi.mocked(getProviderManager).mockReturnValue({
    getSearchProviders: vi
      .fn()
      .mockResolvedValue([{ id: 'serpapi', getProductDetail, searchProducts }]),
  } as never);
  return { getProductDetail, searchProducts };
}

describe('POST /api/wishlists/items/[id]/enrich', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user-1' } as never);
  });

  it('uses the stored SerpAPI product id without searching again', async () => {
    mockItem(JSON.stringify({ serpapiProductId: 'PRODUCT_1' }));
    const { getProductDetail, searchProducts } = mockSerpapi();

    const response = await request();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(searchProducts).not.toHaveBeenCalled();
    expect(getProductDetail).toHaveBeenCalledWith({
      productId: 'PRODUCT_1',
      pageToken: null,
    });
    expect(body.success).toBe(true);
    expect(body.enrichment).toMatchObject({
      currentPrice: '328.00',
      originalPrice: '399.00',
      serpapiProductId: 'PRODUCT_1',
      serpapiPageToken: 'TOKEN_1',
    });
    expect(body.enrichment.sellers).toHaveLength(1);
  });

  it('searches by brand and title for products without a stored SerpAPI id', async () => {
    mockItem();
    const searchProducts = vi.fn().mockResolvedValue([
      {
        productId: 'WRONG',
        pageToken: null,
        title: 'Sony speaker cover',
        url: 'https://other.test/cover',
        image: null,
        images: [],
        price: 20,
        oldPrice: null,
        currency: 'USD',
        retailer: 'Other',
        rating: null,
        reviewCount: null,
        snippet: null,
        tag: null,
      },
      {
        productId: 'PRODUCT_1',
        pageToken: 'TOKEN_1',
        title: 'Sony WH-1000XM5 wireless headphones',
        url: 'https://bestbuy.test/sony',
        image: null,
        images: [],
        price: 328,
        oldPrice: null,
        currency: 'USD',
        retailer: 'Best Buy',
        rating: null,
        reviewCount: null,
        snippet: null,
        tag: null,
      },
    ]);
    const { getProductDetail } = mockSerpapi(searchProducts);

    const response = await request();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(searchProducts).toHaveBeenCalledWith('Sony WH-1000XM5', {
      maxResults: 10,
      allowMarketplaceResults: true,
    });
    expect(getProductDetail).toHaveBeenCalledWith({
      productId: 'PRODUCT_1',
      pageToken: 'TOKEN_1',
    });
    expect(body.success).toBe(true);
    expect(body.enrichment.url).toBe('https://bestbuy.test/sony');
  });

  it('retries with a shortened item name and replaces the old URL', async () => {
    mockItem('{}', {
      title: 'Sony WH-1000XM5 Wireless Noise Canceling Headphones (Black) - Best Buy',
      url: 'https://old-store.test/sony-headphones',
    });
    const searchProducts = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          productId: 'PRODUCT_1',
          pageToken: 'TOKEN_1',
          title: 'Sony WH-1000XM5 Wireless Noise Canceling Headphones',
          url: 'https://shopping.test/sony',
          image: null,
          images: [],
          price: 328,
          oldPrice: null,
          currency: 'USD',
          retailer: 'eBay - seller',
          rating: null,
          reviewCount: null,
          snippet: null,
          tag: null,
        },
      ]);
    mockSerpapi(searchProducts);

    const response = await request();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(searchProducts).toHaveBeenNthCalledWith(
      1,
      'Sony WH-1000XM5 Wireless Noise Canceling Headphones (Black) - Best Buy',
      { maxResults: 10, allowMarketplaceResults: true }
    );
    expect(searchProducts).toHaveBeenNthCalledWith(
      2,
      'Sony WH-1000XM5 Wireless Noise Canceling Headphones',
      { maxResults: 10, allowMarketplaceResults: true }
    );
    expect(body.enrichment.url).toBe('https://shopping.test/sony');
  });

  it('reports when SerpAPI is not configured', async () => {
    mockItem();
    vi.mocked(getProviderManager).mockReturnValue({
      getSearchProviders: vi.fn().mockResolvedValue([]),
    } as never);

    const response = await request();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({
      success: false,
      code: 'serpapi_required',
    });
  });

  it('does not expose another account’s saved product', async () => {
    vi.mocked(prisma.wishlistItem.findFirst).mockResolvedValue(null);

    const response = await request();

    expect(response.status).toBe(404);
  });
});
