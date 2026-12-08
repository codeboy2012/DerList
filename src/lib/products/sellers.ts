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
