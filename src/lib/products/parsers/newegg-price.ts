/**
 * Newegg current-price selectors.
 *
 * The retailer parser and the confidence-based price engine both use this
 * helper, so their selectors, precedence and domains cannot drift apart.
 */

import { isHostnameForDomain } from '@/lib/security/url';

export const NEWEGG_DOMAINS = ['newegg.com', 'newegg.ca'] as const;

export function isNeweggDomain(domain: string | null): boolean {
  return NEWEGG_DOMAINS.some((candidate) => isHostnameForDomain(domain, candidate));
}

const MAIN_PRICE_PATTERN =
  /class=["'][^"']*price-current_2026[^"']*["'][^>]*>[\s\S]*?\$<strong>([0-9,]+)<\/strong><sup>\.(\d{2})<\/sup>/i;

const CONTENT_PRICE_PATTERN = /id=["']product-content["'][^>]*>\s*\$?([0-9,]+(?:\.\d{2})?)/i;

// Kept for older Newegg markup.
const LEGACY_PRICE_PATTERNS = [
  /class=["'][^"']*price-current[^"']*["'][^>]*>[\s\S]*?\$<strong>([0-9,]+)<\/strong><sup>\.(\d{2})<\/sup>/i,
  /class=["'][^"']*price-current[^"']*["'][^>]*>[\s\S]*?\$([0-9,]+(?:\.\d{2})?)/i,
];

export function extractNeweggCurrentPrice(html: string): number | null {
  const mainMatch = html.match(MAIN_PRICE_PATTERN);
  if (mainMatch) {
    const price = parsePrice(mainMatch[1], mainMatch[2]);
    if (price !== null) return price;
  }

  const contentMatch = html.match(CONTENT_PRICE_PATTERN);
  if (contentMatch) {
    const price = parsePrice(contentMatch[1]);
    if (price !== null) return price;
  }

  for (const pattern of LEGACY_PRICE_PATTERNS) {
    const match = html.match(pattern);
    if (!match) continue;

    const price = parsePrice(match[1], match[2]);
    if (price !== null) return price;
  }

  return null;
}

function parsePrice(whole: string, fraction?: string): number | null {
  const normalized = whole.replace(/,/g, '');
  const value = Number.parseFloat(fraction ? `${normalized}.${fraction}` : normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}
