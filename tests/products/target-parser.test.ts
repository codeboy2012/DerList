import { afterEach, describe, expect, it, vi } from 'vitest';
import { runExtractionPipeline } from '@/lib/products/engine/pipeline';
import { targetParser } from '@/lib/products/parsers/target';

const AIRPODS_URL =
  'https://www.target.com/p/ap2022-true-wireless-bluetooth-headphones/-/A-85978609';
const TEST_API_KEY = 'deadbeef'.repeat(5);
const TEST_VISITOR_ID = '01A266C466AF0200BF537F5EE7B22C11';

const airPodsHtml = `
<html>
  <head><title>Apple AirPods Pro 3 : Target</title></head>
  <body>
    <div data-test="product-title"><h1>Apple AirPods Pro 3 Wireless Earbuds</h1></div>
    <div data-module-type="ProductDetailRelatedLinks">
      <a data-test="shopAllBrandLink" href="/b/apple/-/N-5y3ej"><span>Shop all <!-- -->Apple</span></a>
    </div>
    <div data-module-type="ProductDetailPrice">
      <div data-test="module-product-detail-price-v2">
        <div data-test="price-cdui">
          <div data-test="price-cdui-row">
            <div data-test="text-quill">
              <span data-test="text-quill-insert-0">$199.99</span>
              <span data-test="text-quill-insert-1"> reg&nbsp;</span>
              <span data-test="text-quill-insert-2" style="text-decoration: line-through;">$249.99</span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div data-test="image-gallery-item-0">
      <img src="https://example.test/airpods.jpg" />
    </div>
  </body>
</html>
`;

const noPriceHtml = `
<html>
  <head><title>Apple AirPods Pro 3 : Target</title></head>
  <body>
    <div data-test="product-title"><h1>Apple AirPods Pro 3 Wireless Earbuds</h1></div>
    <div data-test="image-gallery-item-0">
      <img src="https://example.test/airpods.jpg" />
    </div>
    <script>
      {"apiKey":"${TEST_API_KEY}","visitorId":"${TEST_VISITOR_ID}","tcin":"85978609","serverLocationVariables":{"zipCode":"43026","store_id":"3991"}}
    </script>
  </body>
</html>
`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Target parser', () => {
  it('reads the current price from the rendered product-detail price module', () => {
    const result = targetParser.extract(airPodsHtml, AIRPODS_URL);

    expect(result.price).toBe(199.99);
    expect(result.currency).toBe('USD');
    expect(result.price).not.toBe(249.99);
    expect(result.confidence).toBeGreaterThanOrEqual(70);
  });

  it('reads the brand and SKU from the page and product URL', () => {
    const result = targetParser.extract(airPodsHtml, AIRPODS_URL);

    expect(result.brand).toBe('Apple');
    expect(result.sku).toBe('85978609');
  });

  it('does not read a recommendation price after a malformed price block', () => {
    const malformedPriceHtml = `
      <div data-test="price-cdui"><span>See price in cart</span></div>
      <div data-module-type="Recommendations">
        <span data-test="text-quill-insert-0">$29.99</span>
      </div>
    `;

    const result = targetParser.extract(malformedPriceHtml, AIRPODS_URL);

    expect(result.price).toBeNull();
  });

  it('does not treat a promotional dollar amount as the product price', () => {
    const promoOnlyHtml = `
      <div data-module-type="ProductDetailPrice">
        <div data-test="module-product-detail-price-v2">
          <div data-test="price-cdui">
            <span data-test="text-quill-insert-0">$50 off</span>
          </div>
        </div>
      </div>
    `;

    const result = targetParser.extract(promoOnlyHtml, AIRPODS_URL);

    expect(result.price).toBeNull();
  });

  it('fills stock from RedSky without replacing the rendered price', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            product: {
              price: { current_retail: 199.99, formatted_current_price: '$199.99' },
              variation_hierarchy: [
                {
                  tcin: '85978609',
                  availability: {
                    is_shipping_available: false,
                    is_primary_store_available: false,
                    is_sold_out: false,
                  },
                },
              ],
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await runExtractionPipeline({
      html: airPodsHtml,
      url: AIRPODS_URL,
      domain: 'target.com',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.price).toBe(199.99);
    expect(result.priceSource).toBe('target-parser');
    expect(result.inStock).toBe(true);
    expect(result.availability).toBe('InStock');
  });

  it('marks the selected variant out of stock when Target says it is sold out', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            product: {
              price: { current_retail: 199.99 },
              variation_hierarchy: [
                {
                  tcin: '85978609',
                  availability: { is_sold_out: true },
                },
              ],
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await runExtractionPipeline({
      html: airPodsHtml,
      url: AIRPODS_URL,
      domain: 'target.com',
    });

    expect(result.inStock).toBe(false);
    expect(result.availability).toBe('OutOfStock');
  });

  it('uses RedSky when the page has no rendered price', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            product: {
              price: {
                current_retail: 199.99,
                formatted_current_price: '$199.99',
              },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await runExtractionPipeline({
      html: noPriceHtml,
      url: AIRPODS_URL,
      domain: 'target.com',
    });

    expect(result.price).toBe(199.99);
    expect(result.currency).toBe('USD');
    expect(result.priceSource).toBe('target-redsky');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const requested = String(fetchMock.mock.calls[0][0]);
    expect(requested).toContain('pdp_client_v1');
    expect(requested).toContain('tcin=85978609');
    expect(requested).toContain(`key=${TEST_API_KEY}`);
    expect(requested).toContain('pricing_store_id=3991');
    expect(requested).toContain(`visitor_id=${TEST_VISITOR_ID}`);
  });

  it('reads the first amount from a formatted RedSky price range', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            product: {
              price: {
                current_retail: null,
                formatted_current_price: '$129.99 - $179.00',
              },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await runExtractionPipeline({
      html: noPriceHtml,
      url: AIRPODS_URL,
      domain: 'target.com',
    });

    expect(result.price).toBe(129.99);
    expect(result.currency).toBe('USD');
    expect(result.priceSource).toBe('target-redsky');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not call RedSky for a non-product Target URL', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await runExtractionPipeline({
      html: noPriceHtml,
      url: 'https://www.target.com/c/airpods/-/N-5xt3q',
      domain: 'target.com',
    });

    expect(result.price).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the price null when RedSky rejects the request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('denied', { status: 435 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await runExtractionPipeline({
      html: noPriceHtml,
      url: AIRPODS_URL,
      domain: 'target.com',
    });

    expect(result.price).toBeNull();
    expect(result.priceSource).toBe('none');
  });
});
