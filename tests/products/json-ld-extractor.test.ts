import { describe, expect, it } from 'vitest';
import { extractFromJsonLd } from '@/lib/products/extractors/json-ld';

describe('JSON-LD image extraction', () => {
  it('keeps the primary image and fills the gallery from every contentUrl image', () => {
    const images = Array.from({ length: 6 }, (_, index) => ({
      '@type': 'ImageObject',
      contentUrl: `https://www.ikea.com/us/en/images/products/shark-${index + 1}.jpg`,
      width: '2000px',
      height: '2000px',
    }));
    const product = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'BLÅHAJ Soft toy - shark',
      sku: '903.735.90',
      image: images,
      offers: {
        '@type': 'Offer',
        price: '29.99',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    };
    const html = `<script type="application/ld+json">${JSON.stringify(product)}</script>`;

    const result = extractFromJsonLd(html);

    expect(result.image).toBe(images[0].contentUrl);
    expect(result.gallery).toEqual(images.slice(1).map((image) => image.contentUrl));
    expect(result.gallery).toHaveLength(5);
  });

  it('prefers contentUrl over url and ignores a bare @id', () => {
    const product = {
      '@type': 'Product',
      name: 'BLÅHAJ Soft toy - shark',
      image: [
        {
          '@type': 'ImageObject',
          '@id': 'https://example.test/product-page',
          url: 'https://example.test/product-page',
          contentUrl: 'https://example.test/primary.jpg',
        },
        { '@type': 'ImageObject', '@id': 'https://example.test/identifier-only' },
        { '@type': 'ImageObject', url: 'https://example.test/secondary.jpg' },
      ],
    };
    const html = `<script type="application/ld+json">${JSON.stringify(product)}</script>`;

    const result = extractFromJsonLd(html);

    expect(result.image).toBe('https://example.test/primary.jpg');
    expect(result.gallery).toEqual(['https://example.test/secondary.jpg']);
  });

  it('reads a single ImageObject contentUrl', () => {
    const product = {
      '@type': 'Product',
      name: 'BLÅHAJ Soft toy - shark',
      image: { '@type': 'ImageObject', contentUrl: 'https://example.test/only.jpg' },
    };
    const html = `<script type="application/ld+json">${JSON.stringify(product)}</script>`;

    const result = extractFromJsonLd(html);

    expect(result.image).toBe('https://example.test/only.jpg');
    expect(result.gallery).toEqual([]);
  });

  it('does not repeat the same image URL', () => {
    const first = 'https://www.ikea.com/us/en/images/products/shark-1.jpg';
    const second = 'https://www.ikea.com/us/en/images/products/shark-2.jpg';
    const product = {
      '@type': 'Product',
      name: 'BLÅHAJ Soft toy - shark',
      image: [
        { '@type': 'ImageObject', contentUrl: first },
        { '@type': 'ImageObject', contentUrl: first },
        { '@type': 'ImageObject', contentUrl: second },
      ],
    };
    const html = `<script type="application/ld+json">${JSON.stringify(product)}</script>`;

    const result = extractFromJsonLd(html);

    expect(result.image).toBe(first);
    expect(result.gallery).toEqual([second]);
  });
});
