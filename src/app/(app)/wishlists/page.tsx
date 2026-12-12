import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, Check, List, Mail, Package, Plus, Search, Users, X } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import {
  getPendingWishlistInvitations,
  getSharedWishlistsForUser,
  type PendingWishlistInvitation,
  type SharedWishlistEntry,
} from '@/lib/wishlists/sharing';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import {
  acceptWishlistInvitationAction,
  declineWishlistInvitationAction,
} from './invitation-actions';
import { WishlistCardActions } from './WishlistCardActions';

export const metadata: Metadata = {
  title: `Wishlists — ${siteConfig.name}`,
};

interface PageProps {
  searchParams: Promise<{ q?: string; filter?: string }>;
}

export default async function WishlistsPage({ searchParams }: PageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const query = params.q?.trim() ?? '';
  const requestedFilter = params.filter;
  const filter =
    requestedFilter === 'shared' || requestedFilter === 'archived' ? requestedFilter : 'active';

  const searchWhere = query
    ? {
        OR: [
          { title: { contains: query, mode: 'insensitive' as const } },
          { description: { contains: query, mode: 'insensitive' as const } },
        ],
      }
    : {};

  const archiveWhere = filter === 'archived' ? { archived: true } : { archived: false };

  const wishlists =
    filter === 'shared'
      ? []
      : await prisma.wishlist.findMany({
          where: { ownerId: user.id, ...searchWhere, ...archiveWhere },
          orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
          select: {
            id: true,
            title: true,
            description: true,
            icon: true,
            color: true,
            visibility: true,
            archived: true,
            updatedAt: true,
            _count: { select: { items: { where: { archived: false } } } },
          },
        });

  const sharedWishlists =
    filter === 'shared' ? await getSharedWishlistsForUser(user.id, query) : [];
  const pendingInvitations =
    filter === 'shared' ? await getPendingWishlistInvitations(user.id, query) : [];

  // Archived products are counted separately so a card never presents hidden
  // products as part of the collection's active contents.
  const archivedCounts =
    wishlists.length > 0
      ? await prisma.wishlistItem.groupBy({
          by: ['wishlistId'],
          where: {
            wishlistId: { in: wishlists.map((wishlist) => wishlist.id) },
            archived: true,
          },
          _count: { _all: true },
        })
      : [];
  const archivedByWishlist = new Map(
    archivedCounts.map((count) => [count.wishlistId, count._count._all])
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <List className="text-accent h-5 w-5" aria-hidden />
          <h1 className="text-foreground text-xl font-semibold">Wishlists</h1>
        </div>
        <Button asChild size="sm">
          <Link href="/wishlists/new">
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New Wishlist
          </Link>
        </Button>
      </div>

      {/* Search + filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form action="/wishlists" method="get" className="flex flex-1 gap-2 min-[1920px]:max-w-3xl">
          {filter !== 'active' && <input type="hidden" name="filter" value={filter} />}
          <div className="relative flex-1">
            <Search
              className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              name="q"
              type="search"
              defaultValue={query}
              placeholder="Search wishlists..."
              className="border-border bg-surface text-foreground placeholder:text-muted focus-visible:ring-ring focus-visible:ring-offset-background flex h-10 w-full rounded-lg border py-2 pr-3 pl-9 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              aria-label="Search wishlists"
            />
          </div>
          <Button type="submit" variant="secondary" size="md">
            Search
          </Button>
        </form>

        <div className="border-border bg-surface flex gap-1 rounded-lg border p-1">
          <FilterLink href="/wishlists" label="Active" active={filter === 'active'} query={query} />
          <FilterLink
            href="/wishlists?filter=shared"
            label="Shared"
            active={filter === 'shared'}
            query={query}
          />
          <FilterLink
            href="/wishlists?filter=archived"
            label="Archived"
            active={filter === 'archived'}
            query={query}
          />
        </div>
      </div>

      {filter === 'shared' ? (
        <SharedTab
          sharedWishlists={sharedWishlists}
          pendingInvitations={pendingInvitations}
          query={query}
        />
      ) : wishlists.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            {filter === 'archived' ? (
              <>
                <Archive className="text-muted-foreground/40 h-10 w-10" />
                <p className="text-muted-foreground text-sm">No archived wishlists.</p>
              </>
            ) : query ? (
              <>
                <Search className="text-muted-foreground/40 h-10 w-10" />
                <p className="text-muted-foreground text-sm">
                  No wishlists match &ldquo;{query}&rdquo;.
                </p>
              </>
            ) : (
              <>
                <List className="text-muted-foreground/40 h-10 w-10" />
                <div className="flex flex-col gap-2">
                  <p className="text-foreground text-sm font-medium">No wishlists yet</p>
                  <p className="text-muted-foreground text-xs">
                    Create your first wishlist to start tracking things you want.
                  </p>
                </div>
                <Button asChild size="sm">
                  <Link href="/wishlists/new">
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    Create Wishlist
                  </Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(440px,1fr))]">
          {wishlists.map((wl, index) => {
            const archivedItems = archivedByWishlist.get(wl.id) ?? 0;
            return (
              <div
                key={wl.id}
                className="group border-border bg-card hover:border-border/60 relative min-w-0 rounded-md border p-5 transition-all focus-within:z-20 hover:z-20 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/10"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/wishlists/${wl.id}`}
                    className="focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span
                      className="bg-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg"
                      style={
                        wl.color ? { backgroundColor: `${wl.color}20`, color: wl.color } : undefined
                      }
                    >
                      {wl.icon || '📋'}
                    </span>
                    <div className="flex min-w-0 flex-col overflow-hidden">
                      <span className="text-foreground group-hover:text-accent flex items-center gap-2 truncate font-medium transition-colors">
                        <span className="truncate">{wl.title}</span>
                        {wl.archived && <Badge variant="warning">Archived</Badge>}
                      </span>
                      {wl.description ? (
                        <span className="text-muted-foreground truncate text-xs">
                          {wl.description}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/60 truncate text-xs italic">
                          No description
                        </span>
                      )}
                    </div>
                  </Link>
                  <WishlistCardActions
                    wishlistId={wl.id}
                    title={wl.title}
                    archived={wl.archived}
                    canMoveUp={index > 0}
                    canMoveDown={index < wishlists.length - 1}
                  />
                </div>

                <div className="text-muted-foreground mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="flex items-center gap-1">
                    <Package className="h-3 w-3" aria-hidden />
                    {wl._count.items} items
                  </span>
                  {archivedItems > 0 && (
                    <span className="flex items-center gap-1">
                      <Archive className="h-3 w-3" aria-hidden />
                      {archivedItems} archived
                    </span>
                  )}
                  <span>Updated {formatDate(wl.updatedAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared tab
// ─────────────────────────────────────────────────────────────────────────────

function SharedTab({
  sharedWishlists,
  pendingInvitations,
  query,
}: {
  sharedWishlists: SharedWishlistEntry[];
  pendingInvitations: PendingWishlistInvitation[];
  query: string;
}) {
  return (
    <div className="flex flex-col gap-8">
      {pendingInvitations.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Mail className="text-accent h-4 w-4" aria-hidden />
            <h2 className="text-foreground text-sm font-semibold">Invitations</h2>
            <Badge variant="accent">{pendingInvitations.length}</Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(600px,1fr))]">
            {pendingInvitations.map((invitation) => (
              <div
                key={invitation.id}
                className="border-accent/25 bg-accent/5 rounded-md border p-4 sm:p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="bg-background flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg">
                    {invitation.wishlist.icon || '📋'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-foreground truncate text-sm font-medium">
                        {invitation.wishlist.title}
                      </p>
                      <Badge variant="accent">Invitation</Badge>
                    </div>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {invitation.invitedBy.displayName} (@{invitation.invitedBy.username}) invited
                      you to view this list.
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <form action={acceptWishlistInvitationAction}>
                    <input type="hidden" name="invitationId" value={invitation.id} />
                    <Button type="submit" size="sm" className="gap-1.5">
                      <Check className="h-3.5 w-3.5" aria-hidden />
                      Accept
                    </Button>
                  </form>
                  <form action={declineWishlistInvitationAction}>
                    <input type="hidden" name="invitationId" value={invitation.id} />
                    <Button type="submit" size="sm" variant="ghost" className="gap-1.5">
                      <X className="h-3.5 w-3.5" aria-hidden />
                      Decline
                    </Button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Users className="text-accent h-4 w-4" aria-hidden />
          <h2 className="text-foreground text-sm font-semibold">Shared with me</h2>
        </div>

        {sharedWishlists.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <Users className="text-muted-foreground/40 h-10 w-10" aria-hidden />
              <p className="text-foreground text-sm font-medium">
                {query ? 'No shared wishlists match your search.' : 'No shared wishlists yet.'}
              </p>
              <p className="text-muted-foreground max-w-sm text-xs">
                {query
                  ? 'Try a different search term.'
                  : 'When someone invites you to their wishlist, it appears here after you accept.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(440px,1fr))]">
            {sharedWishlists.map((entry) => (
              <Link
                key={entry.id}
                href={`/wishlists/shared/${entry.wishlist.id}`}
                className="group border-border bg-card hover:border-border/60 focus-visible:ring-ring flex min-w-0 flex-col gap-4 rounded-md border p-5 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/10 focus-visible:ring-2 focus-visible:outline-none"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className="bg-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg"
                    style={
                      entry.wishlist.color
                        ? {
                            backgroundColor: `${entry.wishlist.color}20`,
                            color: entry.wishlist.color,
                          }
                        : undefined
                    }
                  >
                    {entry.wishlist.icon || '📋'}
                  </span>
                  <div className="flex min-w-0 flex-col overflow-hidden">
                    <span className="text-foreground group-hover:text-accent truncate font-medium transition-colors">
                      {entry.wishlist.title}
                    </span>
                    <span className="text-muted-foreground truncate text-xs">
                      Shared by {entry.wishlist.owner.displayName} (@
                      {entry.wishlist.owner.username})
                    </span>
                    {entry.wishlist.description && (
                      <span className="text-muted-foreground/70 mt-1 truncate text-xs">
                        {entry.wishlist.description}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-muted-foreground mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="flex items-center gap-1">
                    <Package className="h-3 w-3" aria-hidden />
                    {entry.wishlist._count.items} items
                  </span>
                  <Badge variant="accent">View only</Badge>
                  <span>Updated {formatDate(entry.wishlist.updatedAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

function FilterLink({
  href,
  label,
  active,
  query,
}: {
  href: string;
  label: string;
  active: boolean;
  query: string;
}) {
  const url = query
    ? `${href}${href.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}`
    : href;
  return (
    <Link
      href={url}
      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      {label}
    </Link>
  );
}
