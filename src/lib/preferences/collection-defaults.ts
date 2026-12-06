/**
 * Browser-scoped defaults for opening a collection.
 *
 * These are intentionally cookies rather than database fields: they describe
 * how the signed-in collection view starts on this browser, alongside the
 * device-scoped appearance preferences. Every value is validated when it is
 * read so a hand-edited cookie cannot break the collection page.
 */

export const COLLECTION_SORT_COOKIE = 'derlist.collection-sort';
export const COLLECTION_FILTER_COOKIE = 'derlist.collection-filter';
export const COLLECTION_VIEW_COOKIE = 'derlist.collection-view';

export const COLLECTION_DEFAULTS_MAX_AGE = 60 * 60 * 24 * 365;

export const COLLECTION_SORT_VALUES = [
  'position',
  'price-desc',
  'price-asc',
  'name',
  'priority',
  'newest',
] as const;

export const COLLECTION_FILTER_VALUES = ['all', 'unpurchased', 'purchased'] as const;

export const COLLECTION_VIEW_VALUES = ['list', 'category'] as const;

export type CollectionSort = (typeof COLLECTION_SORT_VALUES)[number];
export type CollectionFilter = (typeof COLLECTION_FILTER_VALUES)[number];
export type CollectionView = (typeof COLLECTION_VIEW_VALUES)[number];

export interface CollectionDefaults {
  sort: CollectionSort;
  filter: CollectionFilter;
  view: CollectionView;
}

export const DEFAULT_COLLECTION_DEFAULTS: CollectionDefaults = {
  sort: 'position',
  filter: 'all',
  view: 'category',
};

export const COLLECTION_SORT_OPTIONS: ReadonlyArray<{
  value: CollectionSort;
  label: string;
}> = [
  { value: 'position', label: 'Manual order' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'name', label: 'Name' },
  { value: 'priority', label: 'Priority' },
  { value: 'newest', label: 'Newest' },
];

export const COLLECTION_FILTER_OPTIONS: ReadonlyArray<{
  value: CollectionFilter;
  label: string;
}> = [
  { value: 'all', label: 'All items' },
  { value: 'unpurchased', label: 'Wanted only' },
  { value: 'purchased', label: 'Purchased only' },
];

export const COLLECTION_VIEW_OPTIONS: ReadonlyArray<{
  value: CollectionView;
  label: string;
}> = [
  { value: 'list', label: 'List' },
  { value: 'category', label: 'Categories' },
];

export function isCollectionSort(value: unknown): value is CollectionSort {
  return typeof value === 'string' && (COLLECTION_SORT_VALUES as readonly string[]).includes(value);
}

export function isCollectionFilter(value: unknown): value is CollectionFilter {
  return (
    typeof value === 'string' && (COLLECTION_FILTER_VALUES as readonly string[]).includes(value)
  );
}

export function isCollectionView(value: unknown): value is CollectionView {
  return typeof value === 'string' && (COLLECTION_VIEW_VALUES as readonly string[]).includes(value);
}

export function normalizeCollectionSort(value: unknown): CollectionSort {
  return isCollectionSort(value) ? value : DEFAULT_COLLECTION_DEFAULTS.sort;
}

export function normalizeCollectionFilter(value: unknown): CollectionFilter {
  return isCollectionFilter(value) ? value : DEFAULT_COLLECTION_DEFAULTS.filter;
}

export function normalizeCollectionView(value: unknown): CollectionView {
  return isCollectionView(value) ? value : DEFAULT_COLLECTION_DEFAULTS.view;
}

/**
 * Resolve the stored defaults through a cookie getter.
 *
 * Kept free of Next imports so it can be unit-tested without a request. The
 * caller passes `cookieStore.get(name)?.value` in a Server Component.
 */
export function readCollectionDefaults(
  getCookie: (name: string) => string | undefined
): CollectionDefaults {
  return {
    sort: normalizeCollectionSort(getCookie(COLLECTION_SORT_COOKIE)),
    filter: normalizeCollectionFilter(getCookie(COLLECTION_FILTER_COOKIE)),
    view: normalizeCollectionView(getCookie(COLLECTION_VIEW_COOKIE)),
  };
}
