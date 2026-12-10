/**
 * Product comparison model.
 *
 * A comparison is built from two to four of the signed-in user's saved
 * wishlist items. Everything here is pure: the page loads the rows, this module
 * turns them into a small table model and marks the rows whose values differ.
 */

import { formatPrice } from '@/lib/format';
import { parseStoredSellers } from '@/lib/products/sellers';
import { parseHttpUrl } from '@/lib/security/url';

/** A comparison is useful with two products and stays readable with four. */
export const MAX_COMPARE_ITEMS = 4;

/** One saved product, already flattened for the comparison table. */
export interface ComparisonSource {
  id: string;
  title: string;
  image: string | null;
  currentPrice: string | null;
  targetPrice: string | null;
  currency: string;
  retailer: string | null;
  brand: string | null;
  model: string | null;
  condition: string | null;
  availability: string | null;
  priority: string;
  decision: string;
  quantity: number;
  notes: string | null;
  url: string | null;
  metadata: string | null;
  productId: string | null;
  product: {
    id: string;
    image: string | null;
    currentPrice: string | null;
    specifications: string | null;
  } | null;
  wishlist: { id: string; title: string; icon: string | null };
}

export interface ComparisonItem {
  id: string;
  title: string;
  image: string | null;
  productId: string | null;
  collectionId: string;
  collectionTitle: string;
  collectionIcon: string | null;
}

export interface ComparisonCell {
  text: string;
  /** Optional safe HTTP(S) link for this cell. */
  href?: string;
}

export interface ComparisonRow {
  key: string;
  label: string;
  group: 'details' | 'specs';
  values: ComparisonCell[];
  /** True when the normalised values are not all the same. */
  differs: boolean;
}

export interface ComparisonModel {
  items: ComparisonItem[];
  rows: ComparisonRow[];
  /** Set when every product comes from the same collection. */
  singleCollection: { id: string; title: string } | null;
}

const PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

const DECISION_LABELS: Record<string, string> = {
  UNDECIDED: 'Undecided',
  BUY: 'Buy',
  WAIT: 'Wait',
  SKIP: 'Skip',
};

const EMPTY = '—';

/** Build the table model for the given products, in the order supplied. */
export function buildComparison(sources: ComparisonSource[]): ComparisonModel {
  const items = sources.map((source): ComparisonItem => ({
    id: source.id,
    title: source.title,
    image: source.image ?? source.product?.image ?? null,
    productId: source.productId ?? source.product?.id ?? null,
    collectionId: source.wishlist.id,
    collectionTitle: source.wishlist.title,
    collectionIcon: source.wishlist.icon,
  }));

  const rows: ComparisonRow[] = [
    row(
      'price',
      'Price',
      sources.map((source) => moneyCell(priceOf(source), source.currency))
    ),
    row(
      'target-price',
      'Target price',
      sources.map((source) => moneyCell(source.targetPrice, source.currency))
    ),
    row('retailer', 'Retailer', textCells(sources.map((source) => source.retailer))),
    row('brand', 'Brand', textCells(sources.map((source) => source.brand))),
    row('model', 'Model', textCells(sources.map((source) => source.model))),
    row('condition', 'Condition', textCells(sources.map((source) => source.condition))),
    row('availability', 'Availability', textCells(sources.map((source) => source.availability))),
    row(
      'priority',
      'Priority',
      textCells(sources.map((source) => PRIORITY_LABELS[source.priority] ?? source.priority))
    ),
    row(
      'decision',
      'Decision',
      textCells(sources.map((source) => DECISION_LABELS[source.decision] ?? source.decision))
    ),
    row('quantity', 'Quantity', textCells(sources.map((source) => String(source.quantity)))),
    row('collection', 'Collection', textCells(sources.map((source) => source.wishlist.title))),
    row(
      'seller',
      'Lowest seller',
      textCells(sources.map((source) => lowestSeller(source.metadata)))
    ),
    row('notes', 'Notes', textCells(sources.map((source) => source.notes))),
    row(
      'listing',
      'Original listing',
      sources.map((source): ComparisonCell => {
        const url = parseHttpUrl(source.url);
        return url
          ? { text: url.hostname.replace(/^www\./, ''), href: url.toString() }
          : { text: EMPTY };
      })
    ),
  ];

  rows.push(...specRows(sources));

  const first = sources[0];
  const singleCollection =
    first && sources.every((source) => source.wishlist.id === first.wishlist.id)
      ? { id: first.wishlist.id, title: first.wishlist.title }
      : null;

  return { items, rows, singleCollection };
}

/** Normalise a value so cosmetic differences do not count as a difference. */
export function normaliseComparisonValue(value: string): string {
  return value === EMPTY ? '' : value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function valuesDiffer(values: string[]): boolean {
  return new Set(values.map(normaliseComparisonValue)).size > 1;
}

function row(key: string, label: string, cells: ComparisonCell[]): ComparisonRow {
  return {
    key,
    label,
    group: 'details',
    values: cells,
    differs: valuesDiffer(cells.map((cell) => cell.text)),
  };
}

function textCells(values: Array<string | null | undefined>): ComparisonCell[] {
  return values.map((value) => ({ text: value?.trim() || EMPTY }));
}

function moneyCell(value: string | null | undefined, currency: string): ComparisonCell {
  if (value == null || value.trim() === '') return { text: EMPTY };
  const amount = Number(value);
  if (!Number.isFinite(amount)) return { text: EMPTY };
  return { text: formatPrice(amount, { currency }) };
}

function priceOf(source: ComparisonSource): string | null {
  return source.currentPrice ?? source.product?.currentPrice ?? null;
}

/** Lowest priced seller saved in the item metadata, if any. */
function lowestSeller(metadata: string | null): string | null {
  const sellers = parseStoredSellers(metadata);
  let best: { amount: number; name: string; price: string } | null = null;

  for (const seller of sellers) {
    const amount = parseAmount(seller.price);
    if (amount == null) continue;
    if (!best || amount < best.amount) {
      best = { amount, name: seller.name, price: seller.price };
    }
  }

  if (!best) {
    // No numeric price: still show the first named store rather than nothing.
    return sellers[0]?.name ?? null;
  }

  return best.price ? `${best.name} · ${best.price}` : best.name;
}

function parseAmount(value: string): number | null {
  if (!value) return null;
  const cleaned = value.replace(/[^0-9.,-]/g, '').replace(/,/g, '');
  if (!cleaned) return null;
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? amount : null;
}

/** Build one row per specification key found on any product. */
function specRows(sources: ComparisonSource[]): ComparisonRow[] {
  const maps = sources.map(specMap);
  const labels = new Map<string, string>();

  for (const map of maps) {
    for (const [key, entry] of map) {
      if (!labels.has(key)) labels.set(key, entry.label);
    }
  }

  const rows: ComparisonRow[] = [];
  for (const [key, label] of labels) {
    const values = maps.map((map) => map.get(key)?.value ?? EMPTY);
    rows.push({
      key: `spec:${key}`,
      label,
      group: 'specs',
      values: values.map((value) => ({ text: value })),
      differs: valuesDiffer(values),
    });
  }
  return rows;
}

/**
 * Read specifications from the product record and the saved item metadata.
 *
 * The product's JSON object is the richer source; editor-saved entries in
 * `metadata.specs` win when both describe the same key. Labels keep the first
 * spelling found so the table reads naturally.
 */
function specMap(source: ComparisonSource): Map<string, { label: string; value: string }> {
  const result = new Map<string, { label: string; value: string }>();

  for (const entry of parseProductSpecs(source.product?.specifications)) {
    result.set(entry.key.toLowerCase(), { label: entry.key, value: entry.value });
  }
  for (const entry of parseMetadataSpecs(source.metadata)) {
    result.set(entry.key.toLowerCase(), { label: entry.key, value: entry.value });
  }

  return result;
}

function parseProductSpecs(raw: string | null | undefined): Array<{ key: string; value: string }> {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return [];
  }

  if (Array.isArray(parsed)) return parseSpecArray(parsed);
  if (!parsed || typeof parsed !== 'object') return [];

  return Object.entries(parsed as Record<string, unknown>).flatMap(([key, value]) => {
    const text = specText(value);
    return text ? [{ key: key.trim(), value: text }] : [];
  });
}

function parseMetadataSpecs(raw: string | null | undefined): Array<{ key: string; value: string }> {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];

  const record = parsed as Record<string, unknown>;
  const specs = Array.isArray(record.specs)
    ? record.specs
    : Array.isArray(record.specifications)
      ? record.specifications
      : [];

  return parseSpecArray(specs);
}

function parseSpecArray(entries: unknown[]): Array<{ key: string; value: string }> {
  const specs: Array<{ key: string; value: string }> = [];

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const key = specText(record.key);
    const value = specText(record.value);
    const unit = specText(record.unit);
    if (!key || !value) continue;
    specs.push({ key, value: unit ? `${value} ${unit}` : value });
  }

  return specs;
}

function specText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return '';
}
