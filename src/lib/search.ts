import type { Prisma } from '@prisma/client';

/**
 * Private product search.
 *
 * Every query is scoped to the signed-in user's own, non-archived items. There
 * is no cross-account search and no public index.
 */

export const SEARCH_DECISIONS = ['UNDECIDED', 'BUY', 'WAIT', 'SKIP'] as const;
export type SearchDecision = (typeof SEARCH_DECISIONS)[number];

export const SEARCH_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type SearchPriority = (typeof SEARCH_PRIORITIES)[number];

export const SEARCH_SORTS = ['newest', 'name', 'price-asc', 'price-desc'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export const SEARCH_PURCHASED = ['all', 'yes', 'no'] as const;
export type SearchPurchased = (typeof SEARCH_PURCHASED)[number];

export interface SearchFilters {
  q: string;
  collection: string;
  decision: string;
  priority: string;
  purchased: SearchPurchased;
  sort: SearchSort;
}

type RawParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isOneOf<T extends readonly string[]>(value: string, values: T): value is T[number] {
  return (values as readonly string[]).includes(value);
}

export function parseSearchFilters(params: RawParams): SearchFilters {
  const q = one(params.q).slice(0, 120);
  const collection = one(params.collection).slice(0, 64);
  const decisionRaw = one(params.decision).toUpperCase();
  const priorityRaw = one(params.priority).toUpperCase();
  const purchasedRaw = one(params.purchased).toLowerCase();
  const sortRaw = one(params.sort).toLowerCase();

  return {
    q,
    collection,
    decision: isOneOf(decisionRaw, SEARCH_DECISIONS) ? decisionRaw : '',
    priority: isOneOf(priorityRaw, SEARCH_PRIORITIES) ? priorityRaw : '',
    purchased: isOneOf(purchasedRaw, SEARCH_PURCHASED) ? purchasedRaw : 'all',
    sort: isOneOf(sortRaw, SEARCH_SORTS) ? sortRaw : 'newest',
  };
}

/** A search is active when the user narrowed the result set at all. */
export function hasActiveFilters(filters: SearchFilters): boolean {
  return Boolean(
    filters.q ||
    filters.collection ||
    filters.decision ||
    filters.priority ||
    filters.purchased !== 'all'
  );
}

export function buildSearchWhere(
  userId: string,
  filters: SearchFilters
): Prisma.WishlistItemWhereInput {
  const where: Prisma.WishlistItemWhereInput = {
    archived: false,
    wishlist: { ownerId: userId, archived: false },
  };

  if (filters.collection) where.wishlistId = filters.collection;
  if (filters.decision) where.decision = filters.decision as SearchDecision;
  if (filters.priority) where.priority = filters.priority as SearchPriority;
  if (filters.purchased !== 'all') where.purchased = filters.purchased === 'yes';

  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: 'insensitive' } },
      { brand: { contains: filters.q, mode: 'insensitive' } },
      { model: { contains: filters.q, mode: 'insensitive' } },
      { notes: { contains: filters.q, mode: 'insensitive' } },
      { category: { contains: filters.q, mode: 'insensitive' } },
      { retailer: { contains: filters.q, mode: 'insensitive' } },
      { description: { contains: filters.q, mode: 'insensitive' } },
    ];
  }

  return where;
}

export function buildSearchOrderBy(
  sort: SearchSort
): Prisma.WishlistItemOrderByWithRelationInput[] {
  switch (sort) {
    case 'name':
      return [{ title: 'asc' }];
    case 'price-asc':
      return [{ currentPrice: { sort: 'asc', nulls: 'last' } }, { title: 'asc' }];
    case 'price-desc':
      return [{ currentPrice: { sort: 'desc', nulls: 'last' } }, { title: 'asc' }];
    case 'newest':
    default:
      return [{ createdAt: 'desc' }];
  }
}

export function buildSearchQuery(filters: SearchFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.collection) params.set('collection', filters.collection);
  if (filters.decision) params.set('decision', filters.decision);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.purchased !== 'all') params.set('purchased', filters.purchased);
  if (filters.sort !== 'newest') params.set('sort', filters.sort);
  const query = params.toString();
  return query ? `/search?${query}` : '/search';
}

/** Serialize the non-text filters for a SavedSearch row. */
export function serializeSearchFilters(filters: SearchFilters): string {
  return JSON.stringify({
    collection: filters.collection,
    decision: filters.decision,
    priority: filters.priority,
    purchased: filters.purchased,
    sort: filters.sort,
  });
}

/** Read stored filters back into a search URL. Bad values fall back safely. */
export function savedSearchHref(query: string, rawFilters: string | null): string {
  const parsed = parseStoredFilters(rawFilters);
  return buildSearchQuery({
    q: query,
    collection: parsed.collection,
    decision: parsed.decision,
    priority: parsed.priority,
    purchased: parsed.purchased,
    sort: parsed.sort,
  });
}

function parseStoredFilters(raw: string | null): Omit<SearchFilters, 'q'> {
  const empty: Omit<SearchFilters, 'q'> = {
    collection: '',
    decision: '',
    priority: '',
    purchased: 'all',
    sort: 'newest',
  };

  if (!raw) return empty;

  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const read = (key: string): string =>
      typeof value[key] === 'string' ? (value[key] as string) : '';
    return parseSearchFilters({
      collection: read('collection'),
      decision: read('decision'),
      priority: read('priority'),
      purchased: read('purchased'),
      sort: read('sort'),
    });
  } catch {
    return empty;
  }
}
