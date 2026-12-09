import { describe, expect, it } from 'vitest';
import { isRealStore, parseStoredSellers } from '@/lib/products/sellers';

describe('parseStoredSellers', () => {
  it('reads every valid seller row from item metadata', () => {
    const sellers = parseStoredSellers(
      JSON.stringify({
        sellers: [
          {
            id: '1',
            name: 'Best Buy',
            price: '328.00',
            url: 'https://bestbuy.test/sony',
            availability: 'In stock',
            shipping: 'Free',
            isPreferred: true,
            isVerified: true,
          },
          {
            id: '2',
            name: 'Example Store',
            price: 349,
            url: 'https://example.test/sony',
          },
        ],
      })
    );

    expect(sellers).toHaveLength(2);
    expect(sellers[0]).toMatchObject({
      name: 'Best Buy',
      price: '328.00',
      availability: 'In stock',
      isPreferred: true,
      isVerified: true,
    });
    expect(sellers[1]).toMatchObject({ name: 'Example Store', price: '349' });
  });

  it('skips malformed metadata and rows without a name', () => {
    expect(parseStoredSellers(null)).toEqual([]);
    expect(parseStoredSellers('not json')).toEqual([]);
    expect(
      parseStoredSellers(JSON.stringify({ sellers: [null, {}, { name: '  ' }, 'Best Buy'] }))
    ).toEqual([]);
  });
});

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
