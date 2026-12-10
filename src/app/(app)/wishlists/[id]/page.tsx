import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Archive,
  ArrowLeft,
  Info,
  LayoutGrid,
  List,
  Package,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { getCurrentUser, requireUser } from '@/lib/auth';
import { formatDate, formatPrice } from '@/lib/format';
import {
  isCollectionFilter,
  isCollectionSort,
  isCollectionView,
  readCollectionDefaults,
} from '@/lib/preferences/collection-defaults';
import { prisma } from '@/lib/prisma';
import { wishlistMetadataTitle } from '@/lib/wishlists/metadata';
import { sanitizeTopPicks } from '@/lib/wishlists/top-picks';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { toggleArchiveAction } from '../actions';
import { AddItemPanel } from './AddItemPanel';
import { CompareButton } from './CompareButton';
import { CopyToClipboard } from './CopyToClipboard';
import { CopyWishlistButton } from './CopyWishlistButton';
import { DeleteWishlistButton } from './DeleteWishlistButton';
import { DuplicateManager } from './DuplicateManager';
import { ExportCsvLink } from './ExportCsvLink';
import { RatingExplainer } from './RatingExplainer';
import { TopMostWanted } from './TopMostWanted';
import { TopPicksManager } from './TopPicksManager';
import { WishlistItemsPanel } from './WishlistItemsPanel';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    add?: string;
    sort?: string;
    filter?: string;
    view?: string;
    q?: string;
  }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  // The body renders "Page not found" for a foreign collection, so the title
  // must not reveal one either. The lookup is scoped to the signed-in owner.
  const user = await getCurrentUser();
  return {
    title: await wishlistMetadataTitle(id, user?.id ?? null, 'detail'),
  };
}

export default async function WishlistDetailPage({ params, searchParams }: PageProps) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const showAddForm = sp.add === 'true';

  // Explicit query parameters win; otherwise use the browser-scoped defaults
  // chosen in Settings → Collections. Invalid values fall back safely.
  const cookieStore = await cookies();
  const collectionDefaults = readCollectionDefaults((name) => cookieStore.get(name)?.value);
  const sort = isCollectionSort(sp.sort) ? sp.sort : collectionDefaults.sort;
  const filter = isCollectionFilter(sp.filter) ? sp.filter : collectionDefaults.filter;
  const view = isCollectionView(sp.view) ? sp.view : collectionDefaults.view;
  const query = (sp.q ?? '').trim();

  // Collections this user can move items into. Archived collections are not a
  // valid destination: moving into one would hide the item from normal views.
  const collections = await prisma.wishlist.findMany({
    where: { ownerId: user.id, archived: false },
    orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
    select: { id: true, title: true },
  });

  const wishlist = await prisma.wishlist.findUnique({
    where: { id },
    include: {
      items: {
        where: { archived: false },
        orderBy: [{ purchased: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
      },
      categories: { orderBy: { sortOrder: 'asc' } },
      owner: { select: { username: true } },
    },
  });

  if (!wishlist || wishlist.ownerId !== user.id) {
    notFound();
  }

  const archivedCount = await prisma.wishlistItem.count({
    where: { wishlistId: id, archived: true },
  });

  // ── Serialize items for Client Components ──
  // Prisma Decimal and Date objects cannot cross the Server → Client boundary.
  // Convert Decimals to string|null and Dates to ISO strings at this boundary.
  const serializedItems = wishlist.items.map((item) => ({
    ...item,
    currentPrice: item.currentPrice != null ? item.currentPrice.toString() : null,
    targetPrice: item.targetPrice != null ? item.targetPrice.toString() : null,
    originalPrice: item.originalPrice != null ? item.originalPrice.toString() : null,
    purchasePrice: item.purchasePrice != null ? item.purchasePrice.toString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    purchasedAt: item.purchasedAt?.toISOString() ?? null,
    returnBy: item.returnBy?.toISOString() ?? null,
    warrantyUntil: item.warrantyUntil?.toISOString() ?? null,
    decidedAt: item.decidedAt?.toISOString() ?? null,
  }));

  // Sort items
  const sortedItems = [...serializedItems];
  switch (sort) {
    case 'price-asc':
      sortedItems.sort((a, b) => (Number(a.currentPrice) || 0) - (Number(b.currentPrice) || 0));
      break;
    case 'price-desc':
      sortedItems.sort((a, b) => (Number(b.currentPrice) || 0) - (Number(a.currentPrice) || 0));
      break;
    case 'name':
      sortedItems.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case 'newest':
      sortedItems.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'priority':
      sortedItems.sort((a, b) => (b.starPriority ?? 1) - (a.starPriority ?? 1));
      break;
    default: // 'position' — keep DB order
      break;
  }

  // Filter items by purchase state, then by the search query.
  const statusFiltered =
    filter === 'all'
      ? sortedItems
      : filter === 'purchased'
        ? sortedItems.filter((i) => i.purchased)
        : filter === 'unpurchased'
          ? sortedItems.filter((i) => !i.purchased)
          : sortedItems;

  const matchesQuery = (item: (typeof serializedItems)[number]) => {
    if (!query) return true;
    const needle = query.toLowerCase();
    return [item.title, item.brand, item.model, item.category, item.notes, item.retailer]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  };

  const filteredItems = statusFiltered.filter(matchesQuery);
  const allUnpurchased = serializedItems.filter((item) => !item.purchased);

  // Determine if any items have categories (for showing category view toggle)
  const hasCategories = serializedItems.some((i) => i.category);

  // Resolve curated Top Picks against the active, unpurchased items that are
  // actually available. A removed or archived product must not survive as a
  // hidden pick that blocks the next save.
  const topPicks = sanitizeTopPicks(
    wishlist.topPicks,
    allUnpurchased.map((item) => item.id)
  );

  return (
    <div className="flex flex-col gap-6">
      {/* ─── Header ─── */}
      <div className="flex flex-col gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="h-8 w-8">
            <Link href="/wishlists" aria-label="Back to wishlists">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
            <span
              className="bg-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg"
              style={
                wishlist.color
                  ? { backgroundColor: `${wishlist.color}20`, color: wishlist.color }
                  : undefined
              }
            >
              {wishlist.icon || '📋'}
            </span>
            <div className="flex min-w-0 flex-col overflow-hidden">
              <h1 className="text-foreground truncate text-xl font-semibold">{wishlist.title}</h1>
              {wishlist.description && (
                <p className="text-muted-foreground truncate text-sm">{wishlist.description}</p>
              )}
            </div>
          </div>
        </div>

        {/* Meta bar */}
        <div className="flex flex-wrap items-center gap-2">
          {wishlist.archived && <Badge variant="warning">Archived</Badge>}
          <span className="text-muted-foreground text-xs">
            {serializedItems.length} items
            {archivedCount > 0 ? ` · ${archivedCount} archived` : ''} · Updated{' '}
            {formatDate(wishlist.updatedAt)}
          </span>
          <div className="ml-auto flex w-full flex-wrap gap-2 sm:w-auto">
            {serializedItems.length >= 2 && (
              <CompareButton
                items={serializedItems.map((i) => ({
                  id: i.id,
                  title: i.title,
                  image: i.image,
                  currentPrice: i.currentPrice,
                  currency: i.currency,
                }))}
              />
            )}
            {serializedItems.length >= 2 && <DuplicateManager wishlistId={id} />}
            <ExportCsvLink wishlistId={id} />
            <TopPicksManager
              wishlistId={id}
              items={allUnpurchased.map((i) => ({
                id: i.id,
                title: i.title,
                image: i.image,
                currentPrice: i.currentPrice,
                currency: i.currency,
                retailer: i.retailer,
                brand: i.brand,
              }))}
              initialPicks={topPicks}
            />
            <Button asChild size="sm" variant="secondary">
              <Link href={`/wishlists/${id}/share`}>
                <Users className="h-3.5 w-3.5" aria-hidden />
                Share
              </Link>
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link href={`/wishlists/${id}/edit`}>
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                Edit
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/wishlists/${id}/archive`}>
                <Archive className="h-3.5 w-3.5" aria-hidden />
                Archived{archivedCount > 0 ? ` (${archivedCount})` : ''}
              </Link>
            </Button>
            <form action={toggleArchiveAction}>
              <input type="hidden" name="wishlistId" value={id} />
              <Button type="submit" size="sm" variant="ghost">
                <Archive className="h-3.5 w-3.5" aria-hidden />
                {wishlist.archived ? 'Unarchive' : 'Archive'}
              </Button>
            </form>
            <CopyWishlistButton
              wishlistId={id}
              wishlistTitle={wishlist.title}
              itemCount={serializedItems.length}
            />
            <CopyToClipboard
              wishlistTitle={wishlist.title}
              items={serializedItems.map((i) => ({
                title: i.title,
                currentPrice: i.currentPrice,
                currency: i.currency,
                category: i.category,
                starPriority: i.starPriority,
                purchased: i.purchased,
              }))}
            />
          </div>
        </div>

        {/* Notice / disclaimer */}
        {wishlist.notice && (
          <div className="flex items-start gap-2 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2.5">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden />
            <p className="text-xs leading-relaxed text-blue-300/90">{wishlist.notice}</p>
          </div>
        )}
      </div>

      {/* ─── Rating System Explainer ─── */}
      <RatingExplainer />

      {/* ─── Top 3 Most Wanted ─── */}
      {(topPicks.length > 0 || allUnpurchased.length >= 3) && (
        <TopMostWanted items={allUnpurchased} topPicks={topPicks} />
      )}

      {/* ─── Stats summary ─── */}
      {serializedItems.length > 0 && <WishlistStats items={serializedItems} />}

      {/* ─── Sort/Filter/View controls ─── */}
      {serializedItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <form action={`/wishlists/${id}`} className="relative w-full sm:w-64">
            <input type="hidden" name="sort" value={sort} />
            <input type="hidden" name="filter" value={filter} />
            <input type="hidden" name="view" value={view} />
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
              aria-hidden
            />
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Search this collection"
              aria-label="Search this collection"
              className="border-border bg-surface text-foreground placeholder:text-muted focus-visible:ring-ring h-8 w-full rounded-lg border pr-2 pl-8 text-xs focus-visible:ring-2 focus-visible:outline-none"
            />
          </form>

          {/* Sort */}
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-[11px] font-medium">Sort:</span>
            <div className="border-border bg-surface flex flex-wrap gap-0.5 rounded-lg border p-0.5">
              <SortLink
                id={id}
                current={sort}
                value="position"
                label="Manual"
                filter={filter}
                view={view}
              />
              <SortLink
                id={id}
                current={sort}
                value="price-desc"
                label="Price ↓"
                filter={filter}
                view={view}
              />
              <SortLink
                id={id}
                current={sort}
                value="price-asc"
                label="Price ↑"
                filter={filter}
                view={view}
              />
              <SortLink
                id={id}
                current={sort}
                value="name"
                label="Name"
                filter={filter}
                view={view}
              />
              <SortLink
                id={id}
                current={sort}
                value="priority"
                label="Priority ⭐"
                filter={filter}
                view={view}
              />
              <SortLink
                id={id}
                current={sort}
                value="newest"
                label="Newest"
                filter={filter}
                view={view}
              />
            </div>
          </div>

          {/* Filter */}
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-[11px] font-medium">Show:</span>
            <div className="border-border bg-surface flex flex-wrap gap-0.5 rounded-lg border p-0.5">
              <FilterLink
                id={id}
                current={filter}
                value="all"
                label="All"
                sort={sort}
                view={view}
              />
              <FilterLink
                id={id}
                current={filter}
                value="unpurchased"
                label="Wanted"
                sort={sort}
                view={view}
              />
              <FilterLink
                id={id}
                current={filter}
                value="purchased"
                label="Purchased"
                sort={sort}
                view={view}
              />
            </div>
          </div>

          {/* View mode toggle (only if items have categories) */}
          {hasCategories && (
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground text-[11px] font-medium">View:</span>
              <div className="border-border bg-surface flex flex-wrap gap-0.5 rounded-lg border p-0.5">
                <ViewLink id={id} current={view} value="list" sort={sort} filter={filter}>
                  <List className="h-3.5 w-3.5" />
                </ViewLink>
                <ViewLink id={id} current={view} value="category" sort={sort} filter={filter}>
                  <LayoutGrid className="h-3.5 w-3.5" />
                </ViewLink>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Add item ─── */}
      <div className="flex items-center gap-2">
        <Button asChild size="sm">
          <Link href={`/wishlists/${id}?add=true`}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add Item
          </Link>
        </Button>
      </div>

      {showAddForm && (
        <AddItemPanel
          wishlistId={id}
          wishlistTitle={wishlist.title}
          existingItems={serializedItems.map((item) => ({
            title: item.title,
            url: item.url,
          }))}
        />
      )}

      {/* ─── Items ─── */}
      {serializedItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <Package className="text-muted-foreground/40 h-10 w-10" />
            <div className="flex flex-col gap-1">
              <p className="text-foreground text-sm font-medium">
                {archivedCount > 0 ? 'No active items' : 'No items yet'}
              </p>
              <p className="text-muted-foreground text-xs">
                {archivedCount > 0
                  ? `${archivedCount} archived ${archivedCount === 1 ? 'product is' : 'products are'} hidden from this view. Restore them from the archive whenever you need them.`
                  : 'Add items to this wishlist to start tracking things you want.'}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild size="sm">
                <Link href={`/wishlists/${id}?add=true`}>
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add First Item
                </Link>
              </Button>
              {archivedCount > 0 && (
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/wishlists/${id}/archive`}>
                    <Archive className="h-3.5 w-3.5" aria-hidden />
                    View archived ({archivedCount})
                  </Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : filteredItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <Search className="text-muted-foreground/40 h-8 w-8" aria-hidden />
            <p className="text-foreground text-sm font-medium">No matches</p>
            <p className="text-muted-foreground text-xs">
              {query
                ? `Nothing in this collection matches “${query}”.`
                : 'Nothing matches the current filter.'}
            </p>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/wishlists/${id}?filter=all`}>Clear filters</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <WishlistItemsPanel
          wishlistId={id}
          items={filteredItems}
          allItemIds={serializedItems.map((item) => item.id)}
          collections={collections}
          view={view}
          categoryMeta={wishlist.categories.map((category) => ({
            name: category.name,
            description: category.description,
            externalLink: category.externalLink,
            externalLinkLabel: category.externalLinkLabel,
            icon: category.icon,
            notes: category.notes,
          }))}
        />
      )}

      {/* ─── Delete zone ─── */}
      <div className="border-border border-t pt-6">
        <DeleteWishlistButton wishlistId={id} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

function WishlistStats({
  items,
}: {
  items: Array<{
    currentPrice: string | null;
    currency: string;
    purchased: boolean;
    retailer: string | null;
  }>;
}) {
  const totalItems = items.length;
  const purchasedCount = items.filter((i) => i.purchased).length;
  const remaining = totalItems - purchasedCount;

  const totalsByCurrency = new Map<string, number>();
  for (const item of items) {
    if (item.currentPrice == null) continue;
    const amount = Number(item.currentPrice);
    if (!Number.isFinite(amount)) continue;
    totalsByCurrency.set(item.currency, (totalsByCurrency.get(item.currency) ?? 0) + amount);
  }
  const totals = [...totalsByCurrency.entries()];
  // A single currency reads as one value; a mixed collection is not summed,
  // because adding dollars to euros would be wrong.
  const valueLabel =
    totals.length === 0
      ? '—'
      : totals.length === 1
        ? formatPrice(totals[0][1], { currency: totals[0][0] })
        : 'Mixed currencies';

  const retailers = [...new Set(items.map((i) => i.retailer).filter(Boolean))] as string[];

  return (
    <div className="border-border bg-card grid gap-3 rounded-md border p-4 sm:grid-cols-2 lg:grid-cols-5">
      <StatCell label="Items" value={String(totalItems)} />
      <StatCell label="Value" value={valueLabel} />
      <StatCell label="Purchased" value={String(purchasedCount)} accent="text-success" />
      <StatCell label="Remaining" value={String(remaining)} accent="text-accent" />
      <div className="flex flex-col gap-0.5 sm:col-span-2 lg:col-span-1">
        <span className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
          Retailers
        </span>
        {retailers.length > 0 ? (
          <span className="text-foreground truncate text-xs">
            {retailers.slice(0, 3).join(' · ')}
            {retailers.length > 3 ? ` +${retailers.length - 3}` : ''}
          </span>
        ) : (
          <span className="text-muted-foreground text-xs">—</span>
        )}
      </div>
    </div>
  );
}

function StatCell({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
        {label}
      </span>
      <span className={`text-sm font-semibold tabular-nums ${accent ?? 'text-foreground'}`}>
        {value}
      </span>
    </div>
  );
}

function SortLink({
  id,
  current,
  value,
  label,
  filter,
  view,
}: {
  id: string;
  current: string;
  value: string;
  label: string;
  filter: string;
  view: string;
}) {
  const params = new URLSearchParams();
  // Keep every control explicit so a browser default cannot swallow a manual
  // choice such as "Manual order" when the default sort is different.
  params.set('sort', value);
  params.set('filter', filter);
  params.set('view', view);
  const href = `/wishlists/${id}?${params.toString()}`;
  const active = current === value;
  return (
    <Link
      href={href}
      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
    >
      {label}
    </Link>
  );
}

function FilterLink({
  id,
  current,
  value,
  label,
  sort,
  view,
}: {
  id: string;
  current: string;
  value: string;
  label: string;
  sort: string;
  view: string;
}) {
  const params = new URLSearchParams();
  params.set('sort', sort);
  params.set('filter', value);
  params.set('view', view);
  const href = `/wishlists/${id}?${params.toString()}`;
  const active = current === value;
  return (
    <Link
      href={href}
      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
    >
      {label}
    </Link>
  );
}

function ViewLink({
  id,
  current,
  value,
  sort,
  filter,
  children,
}: {
  id: string;
  current: string;
  value: string;
  sort: string;
  filter: string;
  children: React.ReactNode;
}) {
  const params = new URLSearchParams();
  params.set('sort', sort);
  params.set('filter', filter);
  params.set('view', value);
  const href = `/wishlists/${id}?${params.toString()}`;
  const active = current === value;
  return (
    <Link
      href={href}
      className={`flex items-center justify-center rounded-md px-2 py-1 transition-colors ${active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
      aria-label={`${value} view`}
    >
      {children}
    </Link>
  );
}
