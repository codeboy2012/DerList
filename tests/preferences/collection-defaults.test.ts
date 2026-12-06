import { describe, expect, it } from 'vitest';
import {
  COLLECTION_FILTER_COOKIE,
  COLLECTION_SORT_COOKIE,
  COLLECTION_VIEW_COOKIE,
  DEFAULT_COLLECTION_DEFAULTS,
  normalizeCollectionFilter,
  normalizeCollectionSort,
  normalizeCollectionView,
  readCollectionDefaults,
} from '@/lib/preferences/collection-defaults';

describe('collection defaults', () => {
  it('uses categories as the signed-in default view', () => {
    expect(DEFAULT_COLLECTION_DEFAULTS.view).toBe('category');
    expect(normalizeCollectionView(undefined)).toBe('category');
    expect(normalizeCollectionView('not-a-view')).toBe('category');
  });

  it('falls back to DerList defaults for missing or invalid values', () => {
    expect(normalizeCollectionSort(undefined)).toBe(DEFAULT_COLLECTION_DEFAULTS.sort);
    expect(normalizeCollectionSort('not-a-sort')).toBe(DEFAULT_COLLECTION_DEFAULTS.sort);
    expect(normalizeCollectionFilter(undefined)).toBe(DEFAULT_COLLECTION_DEFAULTS.filter);
    expect(normalizeCollectionFilter('not-a-filter')).toBe(DEFAULT_COLLECTION_DEFAULTS.filter);
    expect(normalizeCollectionView(undefined)).toBe(DEFAULT_COLLECTION_DEFAULTS.view);
    expect(normalizeCollectionView('not-a-view')).toBe(DEFAULT_COLLECTION_DEFAULTS.view);
  });

  it('accepts every supported collection default', () => {
    expect(normalizeCollectionSort('newest')).toBe('newest');
    expect(normalizeCollectionSort('position')).toBe('position');
    expect(normalizeCollectionFilter('purchased')).toBe('purchased');
    expect(normalizeCollectionFilter('unpurchased')).toBe('unpurchased');
    expect(normalizeCollectionView('category')).toBe('category');
    expect(normalizeCollectionView('list')).toBe('list');
  });

  it('reads a complete set of values from cookies', () => {
    const values = new Map([
      [COLLECTION_SORT_COOKIE, 'price-desc'],
      [COLLECTION_FILTER_COOKIE, 'unpurchased'],
      [COLLECTION_VIEW_COOKIE, 'category'],
    ]);

    expect(readCollectionDefaults((name) => values.get(name))).toEqual({
      sort: 'price-desc',
      filter: 'unpurchased',
      view: 'category',
    });
  });

  it('uses defaults for individual missing or tampered cookies', () => {
    const values = new Map([
      [COLLECTION_SORT_COOKIE, 'price-asc'],
      [COLLECTION_FILTER_COOKIE, 'tampered'],
    ]);

    expect(readCollectionDefaults((name) => values.get(name))).toEqual({
      sort: 'price-asc',
      filter: DEFAULT_COLLECTION_DEFAULTS.filter,
      view: DEFAULT_COLLECTION_DEFAULTS.view,
    });
  });
});
