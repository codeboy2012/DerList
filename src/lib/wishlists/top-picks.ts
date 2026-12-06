export interface WishlistTopPick {
  position: number;
  itemId: string;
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
  if (!Array.isArray(value)) return [];

  const validIds = new Set(validItemIds);
  const candidates = value
    .map((entry): WishlistTopPick | null => {
      if (!entry || typeof entry !== 'object') return null;

      const { position, itemId } = entry as { position?: unknown; itemId?: unknown };
      if (
        typeof position !== 'number' ||
        !Number.isInteger(position) ||
        position < 1 ||
        position > 3 ||
        typeof itemId !== 'string' ||
        !validIds.has(itemId)
      ) {
        return null;
      }

      return { position, itemId };
    })
    .filter((pick): pick is WishlistTopPick => pick !== null)
    .sort((a, b) => a.position - b.position);

  const seenPositions = new Set<number>();
  const seenItems = new Set<string>();
  const picks: WishlistTopPick[] = [];

  for (const pick of candidates) {
    if (seenPositions.has(pick.position) || seenItems.has(pick.itemId)) continue;
    seenPositions.add(pick.position);
    seenItems.add(pick.itemId);
    picks.push(pick);
  }

  return picks.slice(0, 3).map((pick, index) => ({ position: index + 1, itemId: pick.itemId }));
}
