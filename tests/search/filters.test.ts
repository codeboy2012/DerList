import { describe, expect, it } from 'vitest';
import {
  buildSearchQuery,
  buildSearchWhere,
  hasActiveFilters,
  parseSearchFilters,
  savedSearchHref,
} from '@/lib/search';

describe('parseSearchFilters', () => {
  it('normalises valid values and falls back on invalid ones', () => {
    const filters = parseSearchFilters({
      q: '  headphones  ',
      collection: ' clx123 ',
      decision: 'buy',
      priority: 'high',
      purchased: 'no',
      sort: 'price-asc',
    });

    expect(filters).toEqual({
      q: 'headphones',
      collection: 'clx123',
      decision: 'BUY',
      priority: 'HIGH',
      purchased: 'no',
      sort: 'price-asc',
    });
  });

  it('ignores unknown enum values instead of trusting the URL', () => {
    const filters = parseSearchFilters({
      decision: 'DELETE',
      priority: 'URGENT',
      purchased: 'maybe',
      sort: 'random',
    });

    expect(filters.decision).toBe('');
    expect(filters.priority).toBe('');
    expect(filters.purchased).toBe('all');
    expect(filters.sort).toBe('newest');
  });

  it('caps a long query', () => {
    expect(parseSearchFilters({ q: 'x'.repeat(300) }).q).toHaveLength(120);
  });
});

describe('hasActiveFilters', () => {
  it('is false for the default view and true when a filter narrows it', () => {
    const base = parseSearchFilters({});
    expect(hasActiveFilters(base)).toBe(false);
    expect(hasActiveFilters({ ...base, purchased: 'yes' })).toBe(true);
    expect(hasActiveFilters({ ...base, q: 'ssd' })).toBe(true);
  });
});

describe('buildSearchQuery', () => {
  it('keeps only non-default values and encodes the query', () => {
    const href = buildSearchQuery({
      q: 'usb c cable',
      collection: '',
      decision: 'WAIT',
      priority: '',
      purchased: 'all',
      sort: 'newest',
    });

    expect(href).toBe('/search?q=usb+c+cable&decision=WAIT');
  });

  it('returns the plain page for the default view', () => {
    expect(
      buildSearchQuery({
        q: '',
        collection: '',
        decision: '',
        priority: '',
        purchased: 'all',
        sort: 'newest',
      })
    ).toBe('/search');
  });
});

describe('buildSearchWhere', () => {
  it('always scopes to the owner and excludes archived items', () => {
    const where = buildSearchWhere('user-1', parseSearchFilters({ q: 'sony', purchased: 'no' }));

    expect(where.archived).toBe(false);
    expect(where.wishlist).toEqual({ ownerId: 'user-1', archived: false });
    expect(where.purchased).toBe(false);
    expect(Array.isArray(where.OR)).toBe(true);
  });
});

describe('savedSearchHref', () => {
  it('rebuilds a link from stored filters', () => {
    const href = savedSearchHref(
      'monitor',
      JSON.stringify({
        collection: 'clx1',
        decision: 'BUY',
        priority: 'HIGH',
        purchased: 'no',
        sort: 'price-desc',
      })
    );

    expect(href).toContain('q=monitor');
    expect(href).toContain('collection=clx1');
    expect(href).toContain('decision=BUY');
    expect(href).toContain('priority=HIGH');
    expect(href).toContain('purchased=no');
    expect(href).toContain('sort=price-desc');
  });

  it('survives malformed stored JSON', () => {
    expect(savedSearchHref('x', '{bad')).toBe('/search?q=x');
  });
});
