/**
 * Wishlist sharing queries.
 *
 * Sharing is opt-in per wishlist. A WishlistMember row means the account has
 * accepted access; a WishlistInvitation row is a pending invite and grants no
 * access until accepted. Both lists are always scoped to the signed-in user.
 */

import { prisma } from '@/lib/prisma';

function searchFilter(query: string) {
  if (!query) return {};
  return {
    OR: [
      { title: { contains: query, mode: 'insensitive' as const } },
      { description: { contains: query, mode: 'insensitive' as const } },
    ],
  };
}

/** Wishlists other owners have shared with this user (accepted only). */
export async function getSharedWishlistsForUser(userId: string, query = '') {
  return prisma.wishlistMember.findMany({
    where: {
      userId,
      wishlist: { archived: false, ...searchFilter(query) },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      role: true,
      createdAt: true,
      wishlist: {
        select: {
          id: true,
          title: true,
          description: true,
          icon: true,
          color: true,
          updatedAt: true,
          owner: { select: { username: true, displayName: true } },
          _count: { select: { items: { where: { archived: false } } } },
        },
      },
    },
  });
}

/** Pending invitations addressed to this user. */
export async function getPendingWishlistInvitations(userId: string, query = '') {
  return prisma.wishlistInvitation.findMany({
    where: {
      invitedUserId: userId,
      wishlist: { archived: false, ...searchFilter(query) },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      role: true,
      createdAt: true,
      invitedBy: { select: { username: true, displayName: true } },
      wishlist: {
        select: {
          id: true,
          title: true,
          description: true,
          icon: true,
          color: true,
          owner: { select: { username: true, displayName: true } },
        },
      },
    },
  });
}

/**
 * Read-only view of a wishlist shared with the user. Only public-safe item
 * fields are selected; notes, target prices and purchase state stay private.
 */
export async function getSharedWishlistForMember(wishlistId: string, userId: string) {
  return prisma.wishlist.findFirst({
    where: { id: wishlistId, members: { some: { userId } } },
    select: {
      id: true,
      title: true,
      description: true,
      notice: true,
      icon: true,
      color: true,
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
    },
  });
}

export type SharedWishlistEntry = Awaited<ReturnType<typeof getSharedWishlistsForUser>>[number];
export type PendingWishlistInvitation = Awaited<
  ReturnType<typeof getPendingWishlistInvitations>
>[number];
export type SharedWishlistView = NonNullable<
  Awaited<ReturnType<typeof getSharedWishlistForMember>>
>;
