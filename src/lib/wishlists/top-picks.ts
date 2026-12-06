import type { Prisma } from '@prisma/client';

export interface WishlistTopPick {
  position: number;
  itemId: string;
}

/** Minimal Prisma surface needed to clean a wishlist's stored Top Picks. */
export type TopPicksClient = Pick<Prisma.TransactionClient, 'wishlist'>;

function readCandidates(value: unknown): WishlistTopPick[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry): WishlistTopPick | null => {
      if (!entry || typeof entry !== 'object') return null;

      const { position, itemId } = entry as { position?: unknown; itemId?: unknown };
      if (
        typeof position !== 'number' ||
        !Number.isInteger(position) ||
        position < 1 ||
        position > 3 ||
        typeof itemId !== 'string'
      ) {
        return null;
      }

      return { position, itemId };
    })
    .filter((pick): pick is WishlistTopPick => pick !== null);
}

/** Sort, de-duplicate, and compact positions so ranks stay 1, 2, 3. */
function compactTopPicks(candidates: WishlistTopPick[]): WishlistTopPick[] {
  const sorted = [...candidates].sort((a, b) => a.position - b.position);
  const seenPositions = new Set<number>();
  const seenItems = new Set<string>();
  const picks: WishlistTopPick[] = [];

  for (const pick of sorted) {
    if (seenPositions.has(pick.position) || seenItems.has(pick.itemId)) continue;
    seenPositions.add(pick.position);
    seenItems.add(pick.itemId);
    picks.push(pick);
  }

  return picks.slice(0, 3).map((pick, index) => ({ position: index + 1, itemId: pick.itemId }));
}

/**
 * Keep only Top Picks that still point at an eligible item.
 *
 * Saved Top Picks live in wishlist JSON, so a deleted, archived, purchased or
 * moved item leaves an id behind. Rendering that id as an empty slot makes it
 * impossible to remove, and submitting it makes the whole save fail. Filtering
 * here also compacts positions so the displayed ranks stay 1, 2, 3.
 */
export function sanitizeTopPicks(
  value: unknown,
  validItemIds: Iterable<string>
): WishlistTopPick[] {
  const validIds = new Set(validItemIds);
  return compactTopPicks(readCandidates(value).filter((pick) => validIds.has(pick.itemId)));
}

/**
 * Remove ids for items that were deleted, archived, or moved out of a
 * collection, preserving the remaining picks and compacting their ranks.
 */
export function removeTopPicksForItems(
  value: unknown,
  removedItemIds: Iterable<string>
): WishlistTopPick[] {
  const removedIds = new Set(removedItemIds);
  return compactTopPicks(readCandidates(value).filter((pick) => !removedIds.has(pick.itemId)));
}

function samePicks(value: unknown, picks: WishlistTopPick[]): boolean {
  if (!Array.isArray(value) || value.length !== picks.length) return false;

  return picks.every((pick, index) => {
    const entry = value[index];
    return (
      entry !== null &&
      typeof entry === 'object' &&
      (entry as { position?: unknown }).position === pick.position &&
      (entry as { itemId?: unknown }).itemId === pick.itemId
    );
  });
}

/**
 * Delete references to items that just left a collection from the stored JSON.
 *
 * Callers must verify that the wishlist belongs to the user and should pass a
 * transaction client when the item mutation is part of a transaction. The read
 * and save paths still sanitize Top Picks, so a missed cleanup cannot surface a
 * stale product.
 */
export async function removeItemsFromStoredTopPicks(
  client: TopPicksClient,
  wishlistId: string,
  removedItemIds: Iterable<string>
): Promise<boolean> {
  const ids = [...new Set(removedItemIds)].filter((id) => typeof id === 'string' && id.length > 0);
  if (ids.length === 0) return false;

  const wishlist = await client.wishlist.findUnique({
    where: { id: wishlistId },
    select: { topPicks: true },
  });
  if (!wishlist || !Array.isArray(wishlist.topPicks)) return false;

  const next = removeTopPicksForItems(wishlist.topPicks, ids);
  if (samePicks(wishlist.topPicks, next)) return false;

  await client.wishlist.update({
    where: { id: wishlistId },
    data: { topPicks: next.map((pick) => ({ position: pick.position, itemId: pick.itemId })) },
  });
  return true;
}

/** Clear every stored pick, used when a collection's active items are removed. */
export async function clearStoredTopPicks(
  client: TopPicksClient,
  wishlistId: string
): Promise<boolean> {
  const wishlist = await client.wishlist.findUnique({
    where: { id: wishlistId },
    select: { topPicks: true },
  });
  if (!wishlist) return false;
  if (Array.isArray(wishlist.topPicks) && wishlist.topPicks.length === 0) return false;

  await client.wishlist.update({
    where: { id: wishlistId },
    data: { topPicks: [] },
  });
  return true;
}
