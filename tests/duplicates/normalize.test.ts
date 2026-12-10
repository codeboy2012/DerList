import { describe, expect, it } from 'vitest';
import {
  findDuplicateGroups,
  findExistingDuplicate,
  normalizeProductUrl,
  normalizeTitle,
} from '@/lib/duplicates';

describe('normalizeProductUrl', () => {
  it('drops www, tracking parameters, the fragment and a trailing slash', () => {
    expect(
      normalizeProductUrl(
        'https://www.Example.com/product/123/?utm_source=newsletter&color=red#reviews'
      )
    ).toBe('https://example.com/product/123?color=red');
  });

  it('sorts the remaining query parameters', () => {
    expect(normalizeProductUrl('https://shop.test/p?b=2&a=1')).toBe('https://shop.test/p?a=1&b=2');
  });

  it('keeps a root path', () => {
    expect(normalizeProductUrl('https://www.shop.test/')).toBe('https://shop.test/');
  });

  it('rejects non-http and malformed URLs', () => {
    expect(normalizeProductUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeProductUrl('not a URL')).toBeNull();
    expect(normalizeProductUrl('https://user:pass@shop.test/p')).toBeNull();
    expect(normalizeProductUrl(null)).toBeNull();
  });
});

describe('normalizeTitle', () => {
  it('ignores case, accents, punctuation and spacing', () => {
    expect(normalizeTitle('  Sony WH-1000XM5  Wireless — Headphones! ')).toBe(
      'sony wh 1000xm5 wireless headphones'
    );
    expect(normalizeTitle('Café Crème')).toBe('cafe creme');
  });
});

describe('findExistingDuplicate', () => {
  const items = [
    { id: 'a', title: 'Sony WH-1000XM5 Wireless Headphones', url: 'https://shop.test/p/1' },
    { id: 'b', title: 'Anker USB-C Cable 2 m', url: 'https://shop.test/p/2' },
  ];

  it('matches the same cleaned URL', () => {
    expect(
      findExistingDuplicate(items, {
        title: 'Different title',
        url: 'https://www.shop.test/p/1?utm_medium=email',
      })?.id
    ).toBe('a');
  });

  it('matches a specific normalised title', () => {
    expect(
      findExistingDuplicate(items, { title: 'sony wh 1000xm5 wireless headphones!' })?.id
    ).toBe('a');
  });

  it('does not match a short generic title', () => {
    expect(findExistingDuplicate(items, { title: 'USB cable' })).toBeNull();
  });
});

describe('findDuplicateGroups', () => {
  it('groups by URL first and does not repeat the pair as a title group', () => {
    const groups = findDuplicateGroups([
      {
        id: 'a',
        title: 'Sony WH-1000XM5 Wireless Headphones',
        url: 'https://shop.test/p/1?utm_source=x',
      },
      {
        id: 'b',
        title: 'Sony WH-1000XM5 Wireless Headphones',
        url: 'https://www.shop.test/p/1',
      },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toBe('url');
    expect(groups[0].items.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('groups different links with the same specific title', () => {
    const groups = findDuplicateGroups([
      { id: 'a', title: 'Anker 737 Power Bank 24000mAh', url: 'https://a.test/1' },
      { id: 'b', title: 'Anker 737 Power Bank 24000mAh', url: 'https://b.test/2' },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toBe('title');
  });

  it('ignores one-off items and short titles', () => {
    expect(
      findDuplicateGroups([
        { id: 'a', title: 'Mouse', url: 'https://a.test/1' },
        { id: 'b', title: 'Mouse', url: 'https://b.test/2' },
        { id: 'c', title: 'A completely different product', url: 'https://c.test/3' },
      ])
    ).toEqual([]);
  });
});
