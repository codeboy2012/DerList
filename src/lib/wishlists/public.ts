/**
 * Public (read-only) wishlist lookup.
 *
 * A collection is visible to anonymous visitors only when its owner marked it
 * PUBLIC and it is not archived. Everything else — PRIVATE/UNLISTED rows,
 * another owner's slug/ID and archived collections — must look nonexistent.
 *
 * The select is deliberately narrow: private fields (notes, target price,
 * purchase state, metadata) never leave the database for a public page.
 */

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

const publicWishlistSelect = {
  id: true,
  ownerId: true,
  slug: true,
  title: true,
  description: true,
  notice: true,
  icon: true,
  updatedAt: true,
  owner: { select: { username: true, displayName: true } },
  items: {
    where: { archived: false },
    orderBy: [{ purchased: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      title: true,
      brand: true,
      retailer: true,
      category: true,
      currentPrice: true,
      currency: true,
      image: true,
      url: true,
      quantity: true,
    },
  },
} satisfies Prisma.WishlistSelect;

const publicWishlistItemSelect = {
  id: true,
  title: true,
  description: true,
  brand: true,
  model: true,
  condition: true,
  retailer: true,
  category: true,
  currentPrice: true,
  originalPrice: true,
  dealInfo: true,
  currency: true,
  image: true,
  url: true,
  quantity: true,
  availability: true,
  wishlist: {
    select: {
      slug: true,
      title: true,
      icon: true,
      owner: { select: { username: true, displayName: true } },
    },
  },
} satisfies Prisma.WishlistItemSelect;

function publicWishlistWhere(username: string, identifier: string): Prisma.WishlistWhereInput {
  return {
    OR: [{ slug: identifier }, { id: identifier }],
    visibility: 'PUBLIC',
    archived: false,
    owner: { username: { equals: username, mode: 'insensitive' } },
  };
}

/**
 * Resolve by the public slug, with an ID fallback so direct links keep working.
 * Both forms are matched in one query; a missing slug doesn't trigger a second
 * lookup.
 */
export async function getPublicWishlist(username: string, slugOrId: string) {
  const identifier = slugOrId.trim();
  if (!identifier) return null;

  return prisma.wishlist.findFirst({
    where: publicWishlistWhere(username, identifier),
    select: publicWishlistSelect,
  });
}

/**
 * What a signed-in visitor may do with a public list. `none` means they are
 * signed in but have no granted access and no pending request.
 */
export type PublicViewerAccess = 'owner' | 'member' | 'pending' | 'none';

/**
 * Resolve the signed-in viewer's relationship to a public list. The public page
 * itself stays readable without a session; this only decides which access
 * affordance to show.
 */
export async function getPublicViewerAccess(
  wishlistId: string,
  ownerId: string,
  userId: string
): Promise<PublicViewerAccess> {
  if (userId === ownerId) return 'owner';

  const [member, pendingRequest] = await Promise.all([
    prisma.wishlistMember.findUnique({
      where: { wishlistId_userId: { wishlistId, userId } },
      select: { id: true },
    }),
    prisma.wishlistAccessRequest.findUnique({
      where: { wishlistId_userId: { wishlistId, userId } },
      select: { id: true },
    }),
  ]);

  if (member) return 'member';
  if (pendingRequest) return 'pending';
  return 'none';
}

/**
 * Lightweight existence check for Proxy, before the streamed page starts.
 * Uses one query rather than loading the full list.
 */
export async function hasPublicWishlist(username: string, slugOrId: string): Promise<boolean> {
  const identifier = slugOrId.trim();
  if (!identifier) return false;

  const wishlist = await prisma.wishlist.findFirst({
    where: publicWishlistWhere(username, identifier),
    select: { id: true },
  });

  return wishlist !== null;
}

/**
 * Item lookups are always nested under the public list, never global. The
 * wishlist is part of the filter, not just the URL: an item ID copied from a
 * private list or a different public list must render as missing here.
 */
function publicWishlistItemWhere(
  username: string,
  wishlistIdentifier: string,
  itemId: string
): Prisma.WishlistItemWhereInput {
  return {
    id: itemId.trim(),
    archived: false,
    wishlist: publicWishlistWhere(username, wishlistIdentifier.trim()),
  };
}

export async function getPublicWishlistItem(
  username: string,
  wishlistIdentifier: string,
  itemId: string
) {
  const wishlistKey = wishlistIdentifier.trim();
  const id = itemId.trim();
  if (!wishlistKey || !id) return null;

  return prisma.wishlistItem.findFirst({
    where: publicWishlistItemWhere(username, wishlistKey, id),
    select: publicWishlistItemSelect,
  });
}

/** Lightweight item existence check for Proxy, scoped to its public list. */
export async function hasPublicWishlistItem(
  username: string,
  wishlistIdentifier: string,
  itemId: string
): Promise<boolean> {
  const wishlistKey = wishlistIdentifier.trim();
  const id = itemId.trim();
  if (!wishlistKey || !id) return false;

  const item = await prisma.wishlistItem.findFirst({
    where: publicWishlistItemWhere(username, wishlistKey, id),
    select: { id: true },
  });

  return item !== null;
}

export type PublicWishlist = NonNullable<Awaited<ReturnType<typeof getPublicWishlist>>>;
export type PublicWishlistItem = PublicWishlist['items'][number];
export type PublicWishlistItemDetail = NonNullable<
  Awaited<ReturnType<typeof getPublicWishlistItem>>
>;
