import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Bookmark,
  BookmarkPlus,
  Package,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatPrice } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import {
  buildSearchOrderBy,
  buildSearchQuery,
  buildSearchWhere,
  hasActiveFilters,
  parseSearchFilters,
  savedSearchHref,
  SEARCH_DECISIONS,
  SEARCH_PRIORITIES,
  SEARCH_PURCHASED,
  SEARCH_SORTS,
} from '@/lib/search';
import { toSafeImageSrc } from '@/lib/security/url';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { deleteSavedSearchAction, saveSearchAction } from './actions';

export const metadata: Metadata = {
  title: `Search — ${siteConfig.name}`,
};

const decisionLabel: Record<string, string> = {
  BUY: 'Buy',
  WAIT: 'Wait',
  SKIP: 'Skip',
  UNDECIDED: 'Undecided',
};

const priorityLabel: Record<string, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

const sortLabel: Record<string, string> = {
  newest: 'Newest',
  name: 'Name',
  'price-asc': 'Price ↑',
  'price-desc': 'Price ↓',
};

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const filters = parseSearchFilters(params);
  const active = hasActiveFilters(filters);

  const [collections, savedSearches, items, total] = await Promise.all([
    prisma.wishlist.findMany({
      where: { ownerId: user.id, archived: false },
      orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
      select: { id: true, title: true, icon: true, archived: true },
    }),
    prisma.savedSearch.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, query: true, filters: true },
    }),
    prisma.wishlistItem.findMany({
      where: buildSearchWhere(user.id, filters),
      orderBy: buildSearchOrderBy(filters.sort),
      take: 100,
      select: {
        id: true,
        title: true,
        image: true,
        brand: true,
        model: true,
        retailer: true,
        category: true,
        currentPrice: true,
        currency: true,
        decision: true,
        priority: true,
        purchased: true,
        productId: true,
        wishlist: { select: { id: true, title: true, icon: true, archived: true } },
        product: { select: { image: true } },
      },
    }),
    prisma.wishlistItem.count({ where: buildSearchWhere(user.id, filters) }),
  ]);

  const error = typeof params.error === 'string' ? params.error : '';
  const saved = typeof params.saved === 'string' ? params.saved : '';
  const clearHref = '/search';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="bg-accent/10 text-accent flex h-8 w-8 items-center justify-center rounded-lg">
              <Search className="h-4 w-4" aria-hidden />
            </span>
            <h1 className="text-foreground text-2xl font-semibold tracking-tight">
              Search your products
            </h1>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Only your own saved products appear here. Nothing is public.
          </p>
        </div>
        <Badge variant="secondary">
          {total} {total === 1 ? 'product' : 'products'}
        </Badge>
      </div>

      {error === 'name' && (
        <p className="border-danger/30 bg-danger/5 text-danger rounded-lg border px-3 py-2 text-xs">
          Give the saved search a name.
        </p>
      )}
      {error === 'empty' && (
        <p className="border-warning/30 bg-warning/5 text-warning rounded-lg border px-3 py-2 text-xs">
          Add a word or a filter before you save this search.
        </p>
      )}
      {error === 'limit' && (
        <p className="border-warning/30 bg-warning/5 text-warning rounded-lg border px-3 py-2 text-xs">
          You have 20 saved searches. Delete one before you add another.
        </p>
      )}
      {saved === '1' && (
        <p className="border-success/30 bg-success/5 text-success rounded-lg border px-3 py-2 text-xs">
          Search saved.
        </p>
      )}

      {savedSearches.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="saved-searches-heading">
          <h2
            id="saved-searches-heading"
            className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase"
          >
            <Bookmark className="h-3.5 w-3.5" aria-hidden />
            Saved searches
          </h2>
          <div className="flex flex-wrap gap-2">
            {savedSearches.map((entry) => (
              <span
                key={entry.id}
                className="border-border bg-card flex max-w-full items-center gap-1 rounded-full border py-1 pr-1 pl-3"
              >
                <Link
                  href={savedSearchHref(entry.query, entry.filters)}
                  className="text-foreground hover:text-accent min-w-0 truncate text-xs font-medium"
                >
                  {entry.name}
                </Link>
                <form action={deleteSavedSearchAction}>
                  <input type="hidden" name="id" value={entry.id} />
                  <button
                    type="submit"
                    className="text-muted-foreground hover:bg-surface hover:text-danger focus-visible:ring-ring flex h-6 w-6 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    aria-label={`Delete saved search ${entry.name}`}
                  >
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                </form>
              </span>
            ))}
          </div>
        </section>
      )}

      <Card>
        <CardContent className="p-4 sm:p-5">
          <form action="/search" method="get" className="flex flex-col gap-3">
            <div className="relative">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                aria-hidden
              />
              <input
                type="search"
                name="q"
                defaultValue={filters.q}
                placeholder="Search title, brand, model, notes, shop…"
                aria-label="Search your products"
                className="border-border bg-surface text-foreground placeholder:text-muted focus-visible:ring-ring h-10 w-full rounded-lg border pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <FilterSelect label="Collection" name="collection" value={filters.collection}>
                <option value="">All collections</option>
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>
                    {collection.icon ? `${collection.icon} ` : ''}
                    {collection.title}
                    {collection.archived ? ' (archived)' : ''}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect label="Decision" name="decision" value={filters.decision}>
                <option value="">Any decision</option>
                {SEARCH_DECISIONS.map((decision) => (
                  <option key={decision} value={decision}>
                    {decisionLabel[decision]}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect label="Priority" name="priority" value={filters.priority}>
                <option value="">Any priority</option>
                {SEARCH_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priorityLabel[priority]}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect label="Purchased" name="purchased" value={filters.purchased}>
                {SEARCH_PURCHASED.map((value) => (
                  <option key={value} value={value}>
                    {value === 'all' ? 'Any state' : value === 'yes' ? 'Purchased' : 'Not bought'}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect label="Sort" name="sort" value={filters.sort}>
                {SEARCH_SORTS.map((value) => (
                  <option key={value} value={value}>
                    {sortLabel[value]}
                  </option>
                ))}
              </FilterSelect>

              <div className="flex items-center gap-2">
                <Button type="submit" size="sm" className="gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                  Apply
                </Button>
                {active && (
                  <Button asChild variant="ghost" size="sm">
                    <Link href={clearHref}>Clear</Link>
                  </Button>
                )}
              </div>
            </div>
          </form>

          {active && (
            <form
              action={saveSearchAction}
              className="border-border mt-4 flex flex-wrap items-center gap-2 border-t pt-4"
            >
              <input type="hidden" name="q" value={filters.q} />
              <input type="hidden" name="collection" value={filters.collection} />
              <input type="hidden" name="decision" value={filters.decision} />
              <input type="hidden" name="priority" value={filters.priority} />
              <input type="hidden" name="purchased" value={filters.purchased} />
              <input type="hidden" name="sort" value={filters.sort} />
              <input
                type="text"
                name="name"
                maxLength={60}
                required
                placeholder="Name this search"
                aria-label="Name this saved search"
                className="border-border bg-surface text-foreground placeholder:text-muted focus-visible:ring-ring h-8 min-w-0 flex-1 rounded-lg border px-2.5 text-xs focus-visible:ring-2 focus-visible:outline-none sm:max-w-xs"
              />
              <Button type="submit" variant="secondary" size="sm" className="gap-1.5">
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden />
                Save this search
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Package className="text-muted-foreground/40 h-10 w-10" aria-hidden />
            <div className="flex flex-col gap-1">
              <p className="text-foreground text-sm font-medium">
                {active ? 'No products match' : 'No products yet'}
              </p>
              <p className="text-muted-foreground max-w-md text-xs leading-relaxed">
                {active
                  ? 'Try a shorter word or remove a filter. Archived products are not included.'
                  : 'Add products to a collection and they will be searchable here.'}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {active && (
                <Button asChild variant="secondary" size="sm">
                  <Link href={clearHref}>Clear filters</Link>
                </Button>
              )}
              <Button asChild size="sm">
                <Link href="/wishlists">Open collections</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((item) => {
            const image = toSafeImageSrc(item.image ?? item.product?.image ?? null);
            const href = item.productId
              ? `/products/${item.productId}`
              : `/wishlists/${item.wishlist.id}`;

            return (
              <article
                key={item.id}
                className="border-border bg-card hover:border-border-hover flex gap-3 rounded-lg border p-3 transition-colors sm:gap-4 sm:p-4"
              >
                <div className="bg-surface flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md sm:h-20 sm:w-20">
                  {image ? (
                    <img
                      src={image}
                      alt=""
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <Package className="text-muted/20 h-6 w-6" aria-hidden />
                  )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-foreground line-clamp-2 text-sm font-semibold">
                        <Link href={href} className="hover:text-accent hover:underline">
                          {item.title}
                        </Link>
                      </h2>
                      <p className="text-muted-foreground mt-0.5 truncate text-[11px]">
                        <Link
                          href={`/wishlists/${item.wishlist.id}`}
                          className="hover:text-foreground"
                        >
                          {item.wishlist.icon ? `${item.wishlist.icon} ` : ''}
                          {item.wishlist.title}
                        </Link>
                        {item.retailer ? ` · ${item.retailer}` : ''}
                        {item.brand ? ` · ${item.brand}` : ''}
                        {item.model ? ` · ${item.model}` : ''}
                      </p>
                    </div>
                    {item.currentPrice != null && (
                      <span className="text-foreground shrink-0 text-sm font-semibold tabular-nums">
                        {formatPrice(Number(item.currentPrice), { currency: item.currency })}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        item.decision === 'BUY'
                          ? 'success'
                          : item.decision === 'WAIT'
                            ? 'warning'
                            : item.decision === 'SKIP'
                              ? 'danger'
                              : 'outline'
                      }
                      className="text-[9px]"
                    >
                      {decisionLabel[item.decision] ?? 'Undecided'}
                    </Badge>
                    <Badge variant="secondary" className="text-[9px]">
                      {priorityLabel[item.priority] ?? 'Medium'}
                    </Badge>
                    {item.purchased && (
                      <Badge variant="success" className="text-[9px]">
                        Purchased
                      </Badge>
                    )}
                    {item.category && (
                      <span className="text-muted-foreground text-[10px]">{item.category}</span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {total > items.length && (
            <p className="text-muted-foreground px-1 pt-2 text-[11px]">
              Showing the first {items.length} of {total} products. Add a filter to narrow the list.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  name,
  value,
  children,
}: {
  label: string;
  name: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
        {label}
      </span>
      <select
        name={name}
        defaultValue={value}
        className="border-border bg-surface text-foreground focus-visible:ring-ring h-8 max-w-full rounded-lg border px-2 text-xs focus-visible:ring-2 focus-visible:outline-none"
      >
        {children}
      </select>
    </label>
  );
}
