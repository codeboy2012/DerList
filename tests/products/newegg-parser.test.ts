import { describe, expect, it } from 'vitest';
import { neweggParser } from '@/lib/products/parsers/newegg';
import { extractNeweggCurrentPrice } from '@/lib/products/parsers/newegg-price';
import { extractBestPrice } from '@/lib/products/price';

const productHtml = `
<html>
  <head>
    <link rel="canonical" href="https://www.newegg.com/samsung-2tb-990-pro-nvme-2-0/p/N82E16820147861" />
  </head>
  <body>
    <h1 class="product-title">SAMSUNG 990 PRO 2TB SSD</h1>
    <div class="product-view-brand has-brand-store">
      <a href="https://www.newegg.com/SAMSUNG/BrandStore/ID-1077" title="SAMSUNG">
        <img class="logo" alt="SAMSUNG" src="https://example.test/brand.gif" />
      </a>
    </div>
    <div class="price-current_2026">
      <span class="price-current-label"></span>$<strong>408</strong><sup>.99</sup>
    </div>
    <div class="price-new-save">
      <li class="price-was"><span class="price-was-data">$423.75</span></li>
    </div>
    <div id="product-content" style="display:none;">408.99</div>
    <h2 class="text-darkgray">Item#:&nbsp;<em>9SIBFJRK7T1631</em></h2>
    <script>
      {"ProductInfo":{"Item":"9SIBFJRK7T1631","Qty":11,"Instock":true,"Stock":1}}
    </script>
    <img class="product-view-img-original" src="https://example.test/product.jpg" />
  </body>
</html>
`;

describe('Newegg parser', () => {
  it('returns the current price, displayed item number and brand', () => {
    const result = neweggParser.extract(
      productHtml,
      'https://www.newegg.com/samsung-2tb-990-pro-nvme-2-0/p/N82E16820147861'
    );

    expect(result.price).toBe(408.99);
    expect(result.currency).toBe('USD');
    expect(result.sku).toBe('9SIBFJRK7T1631');
    expect(result.brand).toBe('SAMSUNG');
    expect(result.inStock).toBe(true);
    expect(result.availability).toBe('InStock');
  });

  it('marks an item out of stock when its embedded state is false', () => {
    const html = productHtml.replace('"Instock":true', '"Instock":false');
    const result = neweggParser.extract(html, 'https://www.newegg.com/p/N82E16820147861');

    expect(result.inStock).toBe(false);
    expect(result.availability).toBe('OutOfStock');
  });

  it('does not read another item’s stock state', () => {
    const html = productHtml.replace(
      '<script>\n      {"ProductInfo"',
      '<script>{"OtherItem":{"Item":"DECOY-123","Instock":false}}</script>\n    <script>\n      {"ProductInfo"'
    );
    const result = neweggParser.extract(html, 'https://www.newegg.com/p/N82E16820147861');

    expect(result.inStock).toBe(true);
    expect(result.availability).toBe('InStock');
  });

  it('prefers the product-view brand over a page-level Visit link', () => {
    const html = `
      <a href="https://www.newegg.com/SAMSUNG/BrandStore/ID-1077" title="Visit SAMSUNG">Visit SAMSUNG</a>
      <div class="product-view-brand has-brand-store">
        <a href="https://www.newegg.com/SAMSUNG/BrandStore/ID-1077" title="SAMSUNG">
          <img class="logo" alt="SAMSUNG" src="https://example.test/brand.gif" />
        </a>
      </div>
    `;

    const result = neweggParser.extract(html, 'https://www.newegg.com/p/N82E16820147861');

    expect(result.brand).toBe('SAMSUNG');
  });

  it('strips Visit from the brand-link fallback', () => {
    const html = `
      <a href="https://www.newegg.com/SAMSUNG/BrandStore/ID-1077" title="Visit SAMSUNG">Visit SAMSUNG</a>
    `;

    const result = neweggParser.extract(html, 'https://www.newegg.com/p/N82E16820147861');

    expect(result.brand).toBe('SAMSUNG');
  });

  it('uses the product-content price when the main price block is absent', () => {
    const html = `
      <h1 class="product-title">SAMSUNG 990 PRO 2TB SSD</h1>
      <div id="product-content" style="display:none;">408.99</div>
    `;

    const result = neweggParser.extract(html, 'https://www.newegg.com/p/N82E16820147861');

    expect(result.price).toBe(408.99);
  });

  it('does not treat CSS item:after text as the item number', () => {
    const html = `
      <style>item:after { color: red; }</style>
      <h1 class="product-title">SAMSUNG 990 PRO 2TB SSD</h1>
    `;

    const result = neweggParser.extract(html, 'https://www.newegg.com/p/N82E16820147861');

    expect(result.sku).toBeNull();
  });
});

describe('Newegg shared current-price extraction', () => {
  const url = 'https://www.newegg.com/p/N82E16820147861';

  it('returns the same main price from the parser and the price engine', () => {
    expect(extractNeweggCurrentPrice(productHtml)).toBe(408.99);
    expect(neweggParser.extract(productHtml, url).price).toBe(408.99);
    expect(extractBestPrice(productHtml, 'newegg.com')).toMatchObject({
      price: 408.99,
      source: 'newegg-product-price',
    });
  });

  it('returns the same product-content fallback from both consumers', () => {
    const html = '<div id="product-content" style="display:none;">408.99</div>';

    expect(extractNeweggCurrentPrice(html)).toBe(408.99);
    expect(neweggParser.extract(html, url).price).toBe(408.99);
    expect(extractBestPrice(html, 'newegg.com')?.price).toBe(408.99);
  });

  it('prefers the main price over a different product-content value', () => {
    const html = productHtml.replace('408.99</div>', '399.99</div>');

    expect(extractNeweggCurrentPrice(html)).toBe(408.99);
    expect(neweggParser.extract(html, url).price).toBe(408.99);
    expect(extractBestPrice(html, 'newegg.com')?.price).toBe(408.99);
  });

  it('returns the same legacy strong/sup price from both consumers', () => {
    const html = '<div class="price-current">$<strong>349</strong><sup>.95</sup></div>';

    expect(extractNeweggCurrentPrice(html)).toBe(349.95);
    expect(neweggParser.extract(html, url).price).toBe(349.95);
    expect(extractBestPrice(html, 'newegg.com')?.price).toBe(349.95);
  });

  it('returns the same legacy price-current fallback from both consumers', () => {
    const html = '<div class="price-current">$349.99</div>';

    expect(extractNeweggCurrentPrice(html)).toBe(349.99);
    expect(neweggParser.extract(html, url).price).toBe(349.99);
    expect(extractBestPrice(html, 'newegg.com')?.price).toBe(349.99);
  });

  it('returns the same price for the Canadian domain', () => {
    expect(extractNeweggCurrentPrice(productHtml)).toBe(408.99);
    expect(neweggParser.extract(productHtml, url).price).toBe(408.99);
    expect(extractBestPrice(productHtml, 'newegg.ca')).toMatchObject({
      price: 408.99,
      source: 'newegg-product-price',
    });
  });
});
