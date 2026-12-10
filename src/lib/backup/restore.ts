/**
 * Additive restore for DerList account exports and CSV files.
 *
 * Nothing in the signed-in account is overwritten or deleted. Collections are
 * created with fresh ids and unique slugs, public visibility is forced back to
 * private, and product links are not restored: a crafted file must not be able
 * to attach an item to a product record it never had access to.
 */

import type { ItemDecision, ItemPriority, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { parseCsvRecords } from './csv';

export const MAX_IMPORT_ITEMS = 5000;
const ITEM_CHUNK = 500;
const MAX_ERRORS = 50;
const MAX_FILE_ITEMS_MESSAGE = 'Only the first 5000 items were restored.';

export interface ImportSummary {
  createdCollections: number;
  createdItems: number;
  skipped: number;
  errors: string[];
}

interface JsonCollection {
  id?: unknown;
  title?: unknown;
  description?: unknown;
  icon?: unknown;
  color?: unknown;
  notice?: unknown;
  archived?: unknown;
  sortOrder?: unknown;
  categories?: unknown;
  items?: unknown;
}

interface JsonCategory {
  id?: unknown;
  name?: unknown;
  description?: unknown;
  notes?: unknown;
  externalLink?: unknown;
  externalLinkLabel?: unknown;
  icon?: unknown;
  sortOrder?: unknown;
}

interface JsonItem {
  title?: unknown;
  description?: unknown;
  url?: unknown;
  image?: unknown;
  brand?: unknown;
  model?: unknown;
  condition?: unknown;
  availability?: unknown;
  retailer?: unknown;
  currentPrice?: unknown;
  targetPrice?: unknown;
  originalPrice?: unknown;
  dealInfo?: unknown;
  currency?: unknown;
  quantity?: unknown;
  priority?: unknown;
  starPriority?: unknown;
  notes?: unknown;
  purchased?: unknown;
  purchasedAt?: unknown;
  archived?: unknown;
  archivedAt?: unknown;
  position?: unknown;
  category?: unknown;
  wishlistCategoryId?: unknown;
  metadata?: unknown;
  decision?: unknown;
  decisionNote?: unknown;
  decidedAt?: unknown;
  purchasePrice?: unknown;
  purchaseRetailer?: unknown;
  returnBy?: unknown;
  warrantyUntil?: unknown;
}

// ─────────────────────────────────────────────────────────────────────────────
// Value helpers
// ─────────────────────────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function toLongText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toMoney(value: unknown): number | null {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value.replace(/[^0-9.-]/g, ''))
        : Number.NaN;
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 99_999_999) return null;
  return Math.round(numeric * 100) / 100;
}

function toInt(value: unknown, min: number, max: number, fallback: number): number {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number.parseInt(value, 10)
        : Number.NaN;
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(numeric)));
}

function toBool(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value !== 'string') return fallback;
  const normal = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normal)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normal)) return false;
  return fallback;
}

function toCurrency(value: unknown): string {
  const text = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^[A-Z]{3}$/.test(text) ? text : 'USD';
}

function toPriority(value: unknown): ItemPriority {
  const text = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (text === 'LOW' || text === 'MEDIUM' || text === 'HIGH' || text === 'CRITICAL') {
    return text;
  }
  return 'MEDIUM';
}

function toDecision(value: unknown): ItemDecision {
  const text = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (text === 'BUY' || text === 'WAIT' || text === 'SKIP' || text === 'UNDECIDED') {
    return text;
  }
  return 'UNDECIDED';
}

function toMetadata(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    return value.trim() ? value.slice(0, 200_000) : null;
  }
  try {
    const encoded = JSON.stringify(value);
    return encoded && encoded !== 'null' ? encoded.slice(0, 200_000) : null;
  } catch {
    return null;
  }
}

function addError(errors: string[], message: string) {
  if (errors.length < MAX_ERRORS) errors.push(message);
}

// ─────────────────────────────────────────────────────────────────────────────
// Slugs
// ─────────────────────────────────────────────────────────────────────────────

function slugify(title: string): string {
  return (
    title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'list'
  );
}

class SlugAllocator {
  constructor(private readonly used: Set<string>) {}

  allocate(title: string, suffix: string): string {
    const base = slugify(title);
    if (!this.used.has(base)) {
      this.used.add(base);
      return base;
    }

    let attempt = 1;
    let candidate = `${base}-${suffix}`;
    while (this.used.has(candidate)) {
      attempt += 1;
      candidate = `${base}-${suffix}-${attempt}`;
    }
    this.used.add(candidate);
    return candidate;
  }
}

async function loadSlugAllocator(userId: string): Promise<SlugAllocator> {
  const rows = await prisma.wishlist.findMany({
    where: { ownerId: userId },
    select: { slug: true },
  });
  return new SlugAllocator(new Set(rows.map((row) => row.slug)));
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared item mapping
// ─────────────────────────────────────────────────────────────────────────────

/** The collection id is added when the rows are written. */
type ItemCreate = Omit<Prisma.WishlistItemCreateManyInput, 'wishlistId'>;

function buildItemData(input: {
  title: string;
  description?: unknown;
  url?: unknown;
  image?: unknown;
  brand?: unknown;
  model?: unknown;
  condition?: unknown;
  availability?: unknown;
  retailer?: unknown;
  currentPrice?: unknown;
  targetPrice?: unknown;
  originalPrice?: unknown;
  dealInfo?: unknown;
  currency?: unknown;
  quantity?: unknown;
  priority?: unknown;
  starPriority?: unknown;
  notes?: unknown;
  purchased?: unknown;
  purchasedAt?: unknown;
  archived?: unknown;
  archivedAt?: unknown;
  position?: unknown;
  category?: unknown;
  wishlistCategoryId?: string | null;
  metadata?: unknown;
  decision?: unknown;
  decisionNote?: unknown;
  decidedAt?: unknown;
  purchasePrice?: unknown;
  purchaseRetailer?: unknown;
  returnBy?: unknown;
  warrantyUntil?: unknown;
}): ItemCreate {
  const purchased = toBool(input.purchased);
  const archived = toBool(input.archived);

  return {
    title: input.title.slice(0, 200),
    description: toLongText(input.description, 1000),
    url: toText(input.url, 2000),
    image: toText(input.image, 2000),
    brand: toText(input.brand, 100),
    model: toText(input.model, 100),
    condition: toText(input.condition, 100),
    availability: toText(input.availability, 200),
    retailer: toText(input.retailer, 100),
    currentPrice: toMoney(input.currentPrice),
    targetPrice: toMoney(input.targetPrice),
    originalPrice: toMoney(input.originalPrice),
    dealInfo: toText(input.dealInfo, 500),
    currency: toCurrency(input.currency),
    quantity: toInt(input.quantity, 1, 999, 1),
    priority: toPriority(input.priority),
    starPriority: toInt(input.starPriority, 1, 4, 1),
    notes: toLongText(input.notes, 2000),
    purchased,
    purchasedAt: purchased ? toDate(input.purchasedAt) : null,
    archived,
    archivedAt: archived ? (toDate(input.archivedAt) ?? new Date()) : null,
    position: toInt(input.position, 0, 1_000_000, 0),
    category: toText(input.category, 100),
    wishlistCategoryId: input.wishlistCategoryId ?? null,
    metadata: toMetadata(input.metadata),
    decision: toDecision(input.decision),
    decisionNote: toText(input.decisionNote, 1000),
    decidedAt: toDecision(input.decision) === 'UNDECIDED' ? null : toDate(input.decidedAt),
    purchasePrice: toMoney(input.purchasePrice),
    purchaseRetailer: toText(input.purchaseRetailer, 100),
    returnBy: toDate(input.returnBy),
    warrantyUntil: toDate(input.warrantyUntil),
  };
}

async function createItems(
  wishlistId: string,
  items: ItemCreate[],
  errors: string[]
): Promise<number> {
  let created = 0;

  for (let index = 0; index < items.length; index += ITEM_CHUNK) {
    const chunk = items.slice(index, index + ITEM_CHUNK);
    try {
      const result = await prisma.wishlistItem.createMany({
        data: chunk.map((item) => ({ ...item, wishlistId })),
      });
      created += result.count;
    } catch (error) {
      addError(errors, error instanceof Error ? error.message : 'Could not save some items.');
    }
  }

  return created;
}

// ─────────────────────────────────────────────────────────────────────────────
// DerList JSON export restore
// ─────────────────────────────────────────────────────────────────────────────

export async function restoreJsonBackup(payload: unknown, userId: string): Promise<ImportSummary> {
  if (!isRecord(payload)) {
    throw new Error('This file is not a DerList export.');
  }

  if (payload.format !== 'derlist-account-export@2') {
    throw new Error('This file is not a supported DerList export. Expected format @2.');
  }

  if (!Array.isArray(payload.collections)) {
    throw new Error('This export has no collections.');
  }

  const summary: ImportSummary = {
    createdCollections: 0,
    createdItems: 0,
    skipped: 0,
    errors: [],
  };

  const slugs = await loadSlugAllocator(userId);
  let itemBudget = MAX_IMPORT_ITEMS;

  for (const rawCollection of payload.collections as unknown[]) {
    if (!isRecord(rawCollection)) {
      summary.skipped += 1;
      continue;
    }

    const collection = rawCollection as JsonCollection;
    const title = toText(collection.title, 100) ?? 'Restored list';
    const categories = Array.isArray(collection.categories)
      ? (collection.categories as JsonCategory[])
      : [];
    const rawItems = Array.isArray(collection.items) ? (collection.items as JsonItem[]) : [];

    try {
      const created = await prisma.wishlist.create({
        data: {
          ownerId: userId,
          title,
          description: toLongText(collection.description, 500),
          // Restored content is private on purpose. A backup must never make
          // a list public again by accident.
          visibility: 'PRIVATE',
          icon: toText(collection.icon, 10),
          color: toText(collection.color, 7),
          notice: toLongText(collection.notice, 2000),
          archived: toBool(collection.archived),
          sortOrder: toInt(collection.sortOrder, 0, 1_000_000, 0),
          slug: slugs.allocate(title, 'restored'),
        },
      });

      summary.createdCollections += 1;

      const categoryIds = new Map<string, string>();
      const categoryNames = new Map<string, string>();

      for (const rawCategory of categories) {
        if (!isRecord(rawCategory)) continue;
        const category = rawCategory as JsonCategory;
        const name = toText(category.name, 100);
        if (!name) continue;

        const key = name.toLowerCase();
        const knownId = categoryNames.get(key);
        if (knownId) {
          if (typeof category.id === 'string') categoryIds.set(category.id, knownId);
          continue;
        }

        const existing = await prisma.wishlistCategory.findUnique({
          where: { wishlistId_name: { wishlistId: created.id, name } },
          select: { id: true },
        });

        const categoryRow =
          existing ??
          (await prisma.wishlistCategory.create({
            data: {
              wishlistId: created.id,
              name,
              description: toLongText(category.description, 1000),
              notes: toLongText(category.notes, 5000),
              externalLink: toText(category.externalLink, 2000),
              externalLinkLabel: toText(category.externalLinkLabel, 200),
              icon: toText(category.icon, 10),
              sortOrder: toInt(category.sortOrder, 0, 1_000_000, 0),
            },
            select: { id: true },
          }));

        categoryNames.set(key, categoryRow.id);
        if (typeof category.id === 'string') categoryIds.set(category.id, categoryRow.id);
      }

      const items: ItemCreate[] = [];
      for (const rawItem of rawItems) {
        if (!isRecord(rawItem)) {
          summary.skipped += 1;
          continue;
        }

        const item = rawItem as JsonItem;
        const itemTitle = toText(item.title, 200);
        if (!itemTitle) {
          summary.skipped += 1;
          continue;
        }

        if (itemBudget <= 0) {
          addError(summary.errors, MAX_FILE_ITEMS_MESSAGE);
          break;
        }

        const categoryId =
          (typeof item.wishlistCategoryId === 'string'
            ? categoryIds.get(item.wishlistCategoryId)
            : undefined) ??
          (typeof item.category === 'string'
            ? categoryNames.get(item.category.trim().toLowerCase())
            : undefined) ??
          null;

        items.push(
          buildItemData({
            ...(item as Record<string, unknown>),
            title: itemTitle,
            wishlistCategoryId: categoryId,
            // Product links can point at a shared record the importer may not
            // own. A restored item starts unlinked; it can be enriched again.
            position: item.position,
          })
        );
        itemBudget -= 1;
      }

      summary.createdItems += await createItems(created.id, items, summary.errors);
    } catch (error) {
      summary.skipped += 1;
      addError(
        summary.errors,
        `"${title}": ${error instanceof Error ? error.message : 'Could not restore this collection.'}`
      );
    }
  }

  return summary;
}

// ─────────────────────────────────────────────────────────────────────────────
// CSV import
// ─────────────────────────────────────────────────────────────────────────────

interface CsvGroup {
  title: string;
  items: ItemCreate[];
  nextPosition: number;
}

export async function importCsvBackup(text: string, userId: string): Promise<ImportSummary> {
  const records = parseCsvRecords(text);
  if (records.length === 0) {
    throw new Error('The CSV file has no data rows.');
  }

  // parseCsvRecords drops blank rows, so an empty file header is the only way
  // to get here with no usable row.
  const hasHeader = Object.keys(records[0] ?? {}).length > 0;
  if (!hasHeader) {
    throw new Error('The CSV file needs a header row.');
  }

  const headerKeys = Object.keys(records[0]);
  if (!headerKeys.includes('title')) {
    throw new Error('The CSV file needs a "title" column.');
  }

  const summary: ImportSummary = {
    createdCollections: 0,
    createdItems: 0,
    skipped: 0,
    errors: [],
  };

  const defaultCollection = `Imported list ${new Date().toISOString().slice(0, 10)}`;
  const groups = new Map<string, CsvGroup>();

  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const title = toText(record.title, 200);

    if (!title) {
      summary.skipped += 1;
      addError(summary.errors, `Row ${index + 2}: missing title.`);
      continue;
    }

    if (index >= MAX_IMPORT_ITEMS) {
      summary.skipped += records.length - MAX_IMPORT_ITEMS;
      addError(summary.errors, MAX_FILE_ITEMS_MESSAGE);
      break;
    }

    const collectionTitle = toText(record.collection, 100) ?? defaultCollection;
    const key = collectionTitle.toLowerCase();
    let group = groups.get(key);

    if (!group) {
      group = { title: collectionTitle, items: [], nextPosition: 0 };
      groups.set(key, group);
    }

    const position = record.position
      ? toInt(record.position, 0, 1_000_000, group.nextPosition)
      : group.nextPosition;
    group.nextPosition = position + 1;

    group.items.push(
      buildItemData({
        title,
        description: record.description,
        url: record.url,
        image: record.image,
        brand: record.brand,
        model: record.model,
        condition: record.condition,
        availability: record.availability,
        retailer: record.retailer,
        currentPrice: record.currentprice,
        targetPrice: record.targetprice,
        originalPrice: record.originalprice,
        dealInfo: record.dealinfo,
        currency: record.currency,
        priority: record.priority,
        starPriority: record.starpriority,
        quantity: record.quantity,
        decision: record.decision,
        purchased: record.purchased,
        purchasePrice: record.purchaseprice,
        purchaseRetailer: record.purchaseretailer,
        purchasedAt: record.purchasedat,
        returnBy: record.returnby,
        warrantyUntil: record.warrantyuntil,
        category: record.category,
        notes: record.notes,
        archived: record.archived,
        position,
      })
    );
  }

  const slugs = await loadSlugAllocator(userId);

  for (const group of groups.values()) {
    try {
      const existing = await prisma.wishlist.findFirst({
        where: {
          ownerId: userId,
          // Import into a visible collection. An archived collection with the
          // same title must not swallow new rows into a hidden list.
          archived: false,
          title: { equals: group.title, mode: 'insensitive' },
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });

      let wishlistId = existing?.id;

      if (!wishlistId) {
        const created = await prisma.wishlist.create({
          data: {
            ownerId: userId,
            title: group.title,
            visibility: 'PRIVATE',
            slug: slugs.allocate(group.title, 'imported'),
          },
          select: { id: true },
        });
        wishlistId = created.id;
        summary.createdCollections += 1;
      }

      summary.createdItems += await createItems(wishlistId, group.items, summary.errors);
    } catch (error) {
      addError(
        summary.errors,
        `"${group.title}": ${error instanceof Error ? error.message : 'Could not import this group.'}`
      );
    }
  }

  return summary;
}
