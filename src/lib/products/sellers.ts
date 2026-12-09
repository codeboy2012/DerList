/**
 * Seller eligibility for Product Lookup.
 *
 * Google Shopping mixes first-party retailers with marketplace sellers such as
 * "eBay - crutchfield_electronics" or "Walmart - Reebelo". DerList only exposes
 * and saves real stores, so marketplace rows are filtered out.
 */

/** Marketplace rows usually append the seller after a dash: "Store - Seller". */
const MARKETPLACE_SELLER_PATTERN = /\s[-–—]\s/;

/** Hosts that are marketplaces regardless of the display name. */
const MARKETPLACE_HOSTS = new Set([
  'ebay.com',
  'etsy.com',
  'mercari.com',
  'poshmark.com',
  'facebook.com',
  'google.com',
]);

/** A seller row stored in a wishlist item's metadata by the product editor. */
export interface StoredSeller {
  id: string;
  name: string;
  logo: string;
  price: string;
  shipping: string;
  tax: string;
  coupon: string;
  promoCode: string;
  url: string;
  availability: string;
  notes: string;
  lastChecked: string;
  isPreferred: boolean;
  isVerified: boolean;
}

/**
 * Read the seller rows the editor saved in `metadata.sellers`.
 *
 * Metadata is user-editable JSON, so every value is checked. Bad rows are
 * skipped instead of reaching the product page.
 */
export function parseStoredSellers(raw: string | null | undefined): StoredSeller[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];

  const sellers = (parsed as Record<string, unknown>).sellers;
  if (!Array.isArray(sellers)) return [];

  return sellers.flatMap((value, index): StoredSeller[] => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    const row = value as Record<string, unknown>;
    const name = text(row.name);
    if (!name) return [];

    return [
      {
        id: text(row.id) || String(index + 1),
        name,
        logo: text(row.logo),
        price: priceText(row.price),
        shipping: text(row.shipping),
        tax: text(row.tax),
        coupon: text(row.coupon),
        promoCode: text(row.promoCode),
        url: text(row.url),
        availability: text(row.availability),
        notes: text(row.notes),
        lastChecked: text(row.lastChecked),
        isPreferred: row.isPreferred === true,
        isVerified: row.isVerified === true,
      },
    ];
  });
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function priceText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

export function isRealStore(
  name: string | null | undefined,
  link: string | null | undefined
): boolean {
  const seller = name?.trim();
  if (!seller || MARKETPLACE_SELLER_PATTERN.test(seller)) return false;

  const host = hostname(link);
  return !host || !MARKETPLACE_HOSTS.has(host);
}

function hostname(link: string | null | undefined): string | null {
  if (!link) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}
