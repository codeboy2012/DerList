import { describe, expect, it } from 'vitest';
import { extractBestPrice } from '@/lib/products/price';

describe('generic price currencies', () => {
  it('reads a GBP price from a price class', () => {
    expect(
      extractBestPrice('<p class="price_color">£51.77</p>', 'books.toscrape.com')
    ).toMatchObject({
      price: 51.77,
      currency: 'GBP',
    });
  });

  it('reads a EUR price with a suffix symbol', () => {
    expect(
      extractBestPrice('<span class="product-price">19.99 €</span>', 'example.com')
    ).toMatchObject({
      price: 19.99,
      currency: 'EUR',
    });
  });
});
