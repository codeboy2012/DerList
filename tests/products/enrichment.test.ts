import { describe, expect, it } from 'vitest';
import {
  buildEnrichmentQueries,
  buildProductEnrichment,
  buildUrlEnrichment,
  mergeUrlWithSerpapiEnrichment,
  pickBestProduct,
} from '@/lib/products/enrichment';
import type { LookupProduct, ProductDetail } from '@/lib/products/lookup-types';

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
  images: ['https://img.test/one.jpg', 'https://img.test/two.jpg'],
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
    {
      name: 'Example Store',
      link: 'https://example.test/sony',
      title: 'Sony WH-1000XM5',
      price: 349,
      originalPrice: null,
      currency: 'USD',
      shipping: 'Free',
      total: 349,
      availability: 'In stock',
      logo: null,
    },
  ],
  reviews: [],
  ratings: [],
  priceHistory: [{ date: '2026-01-01', price: 328, seller: 'Best Buy' }],
  priceHistoryAvailable: true,
  attributes: [{ name: 'Battery life', value: '30 hours' }],
  url: 'https://bestbuy.test/sony',
};

function shoppingProduct(overrides: Partial<LookupProduct> = {}): LookupProduct {
  return {
    productId: 'PRODUCT_1',
    pageToken: 'TOKEN_1',
    title: 'Sony WH-1000XM5',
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
    ...overrides,
  };
}

describe('buildProductEnrichment', () => {
  it('uses the matched shopping URL instead of the old saved URL', () => {
    const enrichment = buildProductEnrichment(detail, {
      url: 'https://shopping.test/sony',
    });

    expect(enrichment.url).toBe('https://shopping.test/sony');
  });

  it('maps the cheapest seller, gallery, specs and price history into editor data', () => {
    const enrichment = buildProductEnrichment(detail);

    expect(enrichment).toMatchObject({
      provider: 'SerpAPI',
      title: 'Sony WH-1000XM5',
      brand: 'Sony',
      currentPrice: '328.00',
      originalPrice: '399.00',
      currency: 'USD',
      image: 'https://img.test/one.jpg',
      retailer: 'Best Buy',
      url: 'https://bestbuy.test/sony',
      serpapiProductId: 'PRODUCT_1',
      serpapiPageToken: 'TOKEN_1',
      rating: 4.7,
      reviewCount: 1234,
      priceRange: '$328 - $399',
    });
    expect(enrichment.sellers).toHaveLength(2);
    expect(enrichment.sellers[0]).toMatchObject({
      name: 'Best Buy',
      price: '328.00',
      isPreferred: true,
    });
    expect(enrichment.specs).toEqual([
      { id: '1', key: 'Battery life', value: '30 hours', unit: '' },
    ]);
    expect(enrichment.priceHistory).toEqual(detail.priceHistory);
  });
});

describe('buildUrlEnrichment', () => {
  it('keeps the exact saved URL and its product data', () => {
    const enrichment = buildUrlEnrichment({
      canonicalUrl: 'https://shop.test/exact-product',
      title: 'Exact Product',
      description: 'The exact product description.',
      brand: 'Exact Brand',
      retailer: 'Exact Shop',
      image: 'https://img.test/exact.jpg',
      gallery: ['https://img.test/exact-2.jpg', 'https://img.test/exact.jpg'],
      currentPrice: 199.99,
      currency: 'USD',
    });

    expect(enrichment).toMatchObject({
      provider: 'URL',
      title: 'Exact Product',
      url: 'https://shop.test/exact-product',
      currentPrice: '199.99',
      retailer: 'Exact Shop',
      serpapiProductId: null,
    });
    expect(enrichment.images).toEqual([
      'https://img.test/exact.jpg',
      'https://img.test/exact-2.jpg',
    ]);
  });
});

describe('mergeUrlWithSerpapiEnrichment', () => {
  it('keeps the URL product core and adds Google Shopping extras', () => {
    const enrichment = mergeUrlWithSerpapiEnrichment(
      {
        canonicalUrl: 'https://shop.test/exact-product',
        title: 'Exact Product',
        description: 'Exact description.',
        brand: 'Exact Brand',
        retailer: 'Exact Shop',
        image: 'https://img.test/exact.jpg',
        gallery: ['https://img.test/exact-2.jpg'],
        currentPrice: 299.99,
        currency: 'USD',
      },
      detail
    );

    expect(enrichment).toMatchObject({
      provider: 'SerpAPI',
      title: 'Exact Product',
      url: 'https://shop.test/exact-product',
      image: 'https://img.test/exact.jpg',
      currentPrice: '299.99',
      retailer: 'Exact Shop',
      serpapiProductId: 'PRODUCT_1',
    });
    expect(enrichment.images).toEqual([
      'https://img.test/exact.jpg',
      'https://img.test/exact-2.jpg',
    ]);
    expect(enrichment.sellers[0]?.name).toBe('Best Buy');
    expect(enrichment.specs[0]?.key).toBe('Battery life');
  });
});

describe('buildEnrichmentQueries', () => {
  it('searches the full name, then a shortened name without the retailer suffix', () => {
    expect(
      buildEnrichmentQueries({
        title: 'Sony WH-1000XM5 Wireless Noise Canceling Headphones (Black) - Best Buy',
        brand: 'Sony',
        url: 'https://www.bestbuy.com/site/sony',
      })
    ).toEqual([
      'Sony WH-1000XM5 Wireless Noise Canceling Headphones (Black) - Best Buy',
      'Sony WH-1000XM5 Wireless Noise Canceling Headphones',
    ]);
  });
});

describe('pickBestProduct', () => {
  it('prefers the closest title and matching retailer host over the first result', () => {
    const unrelated = shoppingProduct({
      productId: 'WRONG',
      title: 'Sony speaker cover',
      url: 'https://other.test/cover',
    });
    const match = shoppingProduct({
      productId: 'RIGHT',
      title: 'Sony WH-1000XM5 wireless headphones',
      url: 'https://bestbuy.test/sony',
    });

    expect(
      pickBestProduct([unrelated, match], {
        title: 'Sony WH-1000XM5',
        brand: 'Sony',
        url: 'https://bestbuy.test/sony',
      })?.productId
    ).toBe('RIGHT');
  });

  it('ignores results without a SerpAPI identifier', () => {
    expect(
      pickBestProduct([shoppingProduct({ productId: null, pageToken: null })], {
        title: 'Sony WH-1000XM5',
        brand: 'Sony',
        url: null,
      })
    ).toBeNull();
  });
});
