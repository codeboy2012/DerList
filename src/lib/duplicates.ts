import { prisma } from '@/lib/prisma';
import { parseHttpUrl } from '@/lib/security/url';

/**
 * Duplicate detection for one collection.
 *
 * Two saved products count as the same when their cleaned links match, or when
 * their cleaned titles match exactly and are long enough to be meaningful.
 * Nothing is merged automatically: the user confirms every merge.
 */

const TRACKING_PARAMS = new Set([
  'gclid',
  'fbclid',
  'msclkid',
  'yclid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'ref',
  'ref_',
  'tag',
  'th',
  'psc',
  'sr_share',
]);

function isTrackingParam(name: string): boolean {
  const key = name.toLowerCase();
  return key.startsWith('utm_') || TRACKING_PARAMS.has(key);
}

/** Clean a product URL so tracking noise does not hide a duplicate. */
export function normalizeUrlForCompare(raw: string | null | undefined): string | null {
  const url = parseHttpUrl(raw);
  if (!url) return null;

  url.hash = '';
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');

  for (const key of [...url.searchParams.keys()]) {
    if (isTrackingParam(key)) url.searchParams.delete(key);
  }

  // Amazon uses several paths for the same ASIN. Collapse them.
  const amazon = url.hostname.endsWith('amazon.com') || url.hostname.endsWith('amazon.ca');
  if (amazon) {
    const asin = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1];
    if (asin) return `${url.protocol}//${url.hostname}/dp/${asin.toUpperCase()}`;
  }

  let pathname = url.pathname.replace(/\/+$/, '');
  if (!pathname) pathname = '/';

  // Sort the remaining parameters so link order cannot hide a duplicate.
  const params = [...url.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  const search = new URLSearchParams(params).toString();
  return `${url.protocol}//${url.hostname}${pathname}${search ? `?${search}` : ''}`;
}

/** Lowercase, strip accents and punctuation, and collapse spaces. */
export function normalizeTitleForCompare(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const MIN_TITLE_LENGTH = 12;

export interface DuplicateItemLike {
  id: string;
  title: string;
  url: string | null;
}

/**
 * Pure comparison used by the add-item route after it loads the collection.
 * URL matches win; otherwise a long, identical cleaned title counts.
 */
export function findExistingDuplicate<T extends DuplicateItemLike>(
  items: T[],
  input: { title: string; url?: string | null }
): T | null {
  const wantedUrl = normalizeUrlForCompare(input.url);
  if (wantedUrl) {
    const byUrl = items.find((item) => normalizeUrlForCompare(item.url) === wantedUrl);
    if (byUrl) return byUrl;
  }

  const wantedTitle = normalizeTitleForCompare(input.title);
  if (wantedTitle.length >= MIN_TITLE_LENGTH) {
    const byTitle = items.find((item) => normalizeTitleForCompare(item.title) === wantedTitle);
    if (byTitle) return byTitle;
  }

  return null;
}

/**
 * Find an existing item that looks like the same product in one collection.
 * URL matches win over title matches.
 */
export async function findDuplicateItem(
  wishlistId: string,
  userId: string,
  input: { url?: string | null; title: string; excludeId?: string }
): Promise<{ id: string; title: string } | null> {
  const items = await prisma.wishlistItem.findMany({
    where: {
      wishlistId,
      archived: false,
      wishlist: { ownerId: userId },
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
    },
    select: { id: true, title: true, url: true },
  });

  const wantedUrl = normalizeUrlForCompare(input.url);
  if (wantedUrl) {
    const byUrl = items.find((item) => normalizeUrlForCompare(item.url) === wantedUrl);
    if (byUrl) return { id: byUrl.id, title: byUrl.title };
  }

  const wantedTitle = normalizeTitleForCompare(input.title);
  if (wantedTitle.length >= MIN_TITLE_LENGTH) {
    const byTitle = items.find((item) => normalizeTitleForCompare(item.title) === wantedTitle);
    if (byTitle) return { id: byTitle.id, title: byTitle.title };
  }

  return null;
}

/**
 * Group items that share a cleaned link first, then group the remaining items
 * by an identical, specific title. A pair that already matched by link is not
 * repeated as a title group.
 */
export function buildDuplicateGroups<T extends DuplicateItemLike>(
  items: T[]
): Array<{ items: T[]; reason: 'url' | 'title' }> {
  const groups: Array<{ items: T[]; reason: 'url' | 'title' }> = [];
  const used = new Set<string>();

  const byUrl = new Map<string, T[]>();
  for (const item of items) {
    const url = normalizeUrlForCompare(item.url);
    if (!url) continue;
    const group = byUrl.get(url) ?? [];
    group.push(item);
    byUrl.set(url, group);
  }

  for (const group of byUrl.values()) {
    if (group.length < 2) continue;
    groups.push({ items: group, reason: 'url' });
    for (const item of group) used.add(item.id);
  }

  const byTitle = new Map<string, T[]>();
  for (const item of items) {
    if (used.has(item.id)) continue;
    const title = normalizeTitleForCompare(item.title);
    if (title.length < MIN_TITLE_LENGTH) continue;
    const group = byTitle.get(title) ?? [];
    group.push(item);
    byTitle.set(title, group);
  }

  for (const group of byTitle.values()) {
    if (group.length < 2) continue;
    groups.push({ items: group, reason: 'title' });
  }

  return groups.sort((a, b) => b.items.length - a.items.length);
}

export const findDuplicateGroups = buildDuplicateGroups;
export const normalizeProductUrl = normalizeUrlForCompare;
export const normalizeTitle = normalizeTitleForCompare;

export interface DuplicateGroupItem {
  id: string;
  title: string;
  image: string | null;
  currentPrice: string | null;
  currency: string;
  url: string | null;
}

export async function duplicateGroupsForCollection(
  wishlistId: string,
  userId: string
): Promise<Array<{ reason: 'url' | 'title'; items: DuplicateGroupItem[] }>> {
  const items = await prisma.wishlistItem.findMany({
    where: { wishlistId, archived: false, wishlist: { ownerId: userId } },
    select: {
      id: true,
      title: true,
      url: true,
      image: true,
      currentPrice: true,
      currency: true,
    },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  });

  return buildDuplicateGroups(items).map((group) => ({
    reason: group.reason,
    items: group.items.map((item) => ({
      id: item.id,
      title: item.title,
      image: item.image,
      currentPrice: item.currentPrice?.toString() ?? null,
      currency: item.currency,
      url: item.url,
    })),
  }));
}

/** Fill missing fields on the kept item, then remove the duplicate row. */
export async function mergeWishlistItems(options: {
  targetId: string;
  sourceId: string;
  userId: string;
}): Promise<{ ok: true; wishlistId: string } | { ok: false; error: string }> {
  const { targetId, sourceId, userId } = options;

  if (!targetId || !sourceId || targetId === sourceId) {
    return { ok: false, error: 'Choose two different products to merge.' };
  }

  const items = await prisma.wishlistItem.findMany({
    where: {
      id: { in: [targetId, sourceId] },
      archived: false,
      wishlist: { ownerId: userId },
    },
    include: { wishlist: { select: { ownerId: true } } },
  });

  const target = items.find((item) => item.id === targetId);
  const source = items.find((item) => item.id === sourceId);

  if (!target || !source) return { ok: false, error: 'Product not found.' };
  if (target.wishlistId !== source.wishlistId) {
    return { ok: false, error: 'Products must be in the same collection.' };
  }

  const mergedMetadata = mergeMetadata(target.metadata, source.metadata);

  await prisma.$transaction([
    prisma.wishlistItem.update({
      where: { id: target.id },
      data: {
        description: target.description ?? source.description,
        url: target.url ?? source.url,
        image: target.image ?? source.image,
        brand: target.brand ?? source.brand,
        model: target.model ?? source.model,
        condition: target.condition ?? source.condition,
        availability: target.availability ?? source.availability,
        retailer: target.retailer ?? source.retailer,
        currentPrice: target.currentPrice ?? source.currentPrice,
        targetPrice: target.targetPrice ?? source.targetPrice,
        originalPrice: target.originalPrice ?? source.originalPrice,
        dealInfo: target.dealInfo ?? source.dealInfo,
        currency: target.currency || source.currency,
        starPriority: Math.max(target.starPriority, source.starPriority),
        priority: higherPriority(target.priority, source.priority),
        // The two rows describe the same product, so the kept row carries the
        // combined quantity. Cap it at the same limit the editor uses.
        quantity: Math.min(999, Math.max(1, target.quantity + source.quantity)),
        purchased: target.purchased || source.purchased,
        purchasedAt: target.purchasedAt ?? source.purchasedAt,
        purchasePrice: target.purchasePrice ?? source.purchasePrice,
        purchaseRetailer: target.purchaseRetailer ?? source.purchaseRetailer,
        returnBy: target.returnBy ?? source.returnBy,
        warrantyUntil: target.warrantyUntil ?? source.warrantyUntil,
        decision: target.decision !== 'UNDECIDED' ? target.decision : source.decision,
        decisionNote: target.decisionNote ?? source.decisionNote,
        decidedAt: target.decidedAt ?? source.decidedAt,
        category: target.category ?? source.category,
        wishlistCategoryId: target.wishlistCategoryId ?? source.wishlistCategoryId,
        productId: target.productId ?? source.productId,
        notes: mergeNotes(target.notes, source.notes),
        metadata: mergedMetadata,
      },
    }),
    prisma.wishlistItem.delete({ where: { id: source.id } }),
  ]);

  return { ok: true, wishlistId: target.wishlistId };
}

const PRIORITY_RANK: Record<string, number> = {
  LOW: 0,
  MEDIUM: 1,
  HIGH: 2,
  CRITICAL: 3,
};

function higherPriority(
  a: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  b: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
  return (PRIORITY_RANK[b] ?? 0) > (PRIORITY_RANK[a] ?? 0) ? b : a;
}

function mergeNotes(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b || a.trim() === b.trim()) return a;
  return `${a}\n\n${b}`.slice(0, 2000);
}

function mergeMetadata(a: string | null, b: string | null): string | null {
  const parse = (value: string | null): Record<string, unknown> | null => {
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  };

  const left = parse(a);
  const right = parse(b);
  if (!left && !right) return a ?? b;

  const merged: Record<string, unknown> = { ...(right ?? {}), ...(left ?? {}) };
  return JSON.stringify(merged);
}
