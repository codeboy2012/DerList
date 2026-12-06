import { describe, expect, it } from 'vitest';
import {
  parseSearchOSResults,
  parseSearchOSSearchData,
  parseSearchOSSuggestions,
} from '@/lib/searchos';

describe('SearchOS result normalization', () => {
  it('keeps safe product URLs and derives the display domain', () => {
    expect(
      parseSearchOSResults([
        {
          title: '  Keychron Q1 Pro  ',
          url: 'https://www.keychron.com/products/q1-pro',
          snippet: '  A 75% wireless keyboard. ',
          score: 9.4,
        },
      ])
    ).toEqual([
      {
        title: 'Keychron Q1 Pro',
        url: 'https://www.keychron.com/products/q1-pro',
        domain: 'keychron.com',
        snippet: 'A 75% wireless keyboard.',
        score: 9.4,
      },
    ]);
  });

  it('drops unsafe URLs, embedded credentials and duplicates', () => {
    const results = parseSearchOSResults([
      { title: 'Script', url: 'javascript:alert(1)' },
      { title: 'FTP', url: 'ftp://example.com/product' },
      { title: 'Credentials', url: 'https://user:pass@example.com/product' },
      { title: 'One', url: 'https://shop.example.com/p/1' },
      { title: 'One again', url: 'https://shop.example.com/p/1' },
    ]);

    expect(results.map((result) => result.title)).toEqual(['One']);
  });

  it('caps results and tolerates unknown fields', () => {
    const results = parseSearchOSResults(
      Array.from({ length: 30 }, (_, index) => ({
        title: `Product ${index}`,
        url: `https://example.com/p/${index}`,
      }))
    );

    expect(results).toHaveLength(20);
    expect(results[0]?.score).toBeNull();
    expect(results[0]?.snippet).toBeNull();
  });
});

describe('SearchOS response parsing', () => {
  it('maps metadata and provider names', () => {
    const parsed = parseSearchOSSearchData(
      {
        query: 'mechanical keyboard',
        results: [{ title: 'Q1 Pro', url: 'https://keychron.com/q1-pro' }],
        total: 42,
        took_ms: 182.5,
        has_more: true,
        next_cursor: 'next-page',
        providers: ['web', 'searxng', 'web'],
      },
      'fallback'
    );

    expect(parsed).toMatchObject({
      query: 'mechanical keyboard',
      total: 42,
      tookMs: 182.5,
      hasMore: true,
      nextCursor: 'next-page',
      providers: ['web', 'searxng'],
    });
    expect(parsed.results).toHaveLength(1);
  });

  it('falls back to an empty result set for malformed payloads', () => {
    expect(parseSearchOSSearchData(null, 'monitor')).toEqual({
      query: 'monitor',
      results: [],
      total: null,
      tookMs: null,
      hasMore: false,
      nextCursor: null,
      providers: [],
    });
  });

  it('normalizes suggestion arrays and caps them at six', () => {
    expect(
      parseSearchOSSuggestions([
        'gaming monitor',
        { text: 'gaming monitor' },
        '  gaming   monitor arm ',
        'gaming mouse',
        'gaming keyboard',
        'gaming headset',
        'gaming chair',
        'gaming desk',
      ])
    ).toEqual([
      'gaming monitor',
      'gaming monitor arm',
      'gaming mouse',
      'gaming keyboard',
      'gaming headset',
      'gaming chair',
    ]);
  });
});
