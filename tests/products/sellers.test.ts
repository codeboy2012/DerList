import { describe, expect, it } from 'vitest';
import { isRealStore } from '@/lib/products/sellers';

describe('isRealStore', () => {
  it('accepts first-party retailers', () => {
    expect(isRealStore('Best Buy', 'https://www.bestbuy.com/site/product')).toBe(true);
    expect(isRealStore('B&H Photo Video', 'https://www.bhphotovideo.com/c/product')).toBe(true);
    expect(isRealStore('Sony', 'https://electronics.sony.com/audio/headphones')).toBe(true);
    expect(isRealStore('Local Shop', null)).toBe(true);
  });

  it('rejects marketplace seller suffixes', () => {
    expect(isRealStore('eBay - crutchfield_electronics', 'https://www.ebay.com/itm/123')).toBe(
      false
    );
    expect(isRealStore('Walmart - Reebelo', 'https://www.walmart.com/ip/123')).toBe(false);
    expect(isRealStore('Amazon - SomeSeller', 'https://www.amazon.com/dp/123')).toBe(false);
  });

  it('rejects marketplace hosts even without a seller suffix', () => {
    expect(isRealStore('eBay', 'https://www.ebay.com/itm/123')).toBe(false);
    expect(isRealStore('Etsy', 'https://www.etsy.com/listing/123')).toBe(false);
    expect(isRealStore('Google Shopping', 'https://www.google.com/shopping/product/123')).toBe(
      false
    );
  });

  it('rejects rows without a seller name', () => {
    expect(isRealStore(null, 'https://www.bestbuy.com/site/product')).toBe(false);
    expect(isRealStore('   ', 'https://www.bestbuy.com/site/product')).toBe(false);
  });
});
