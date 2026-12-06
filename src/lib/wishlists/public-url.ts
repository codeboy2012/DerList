import { siteConfig } from '@/lib/site-config';

/** Relative path for a public wishlist. */
export function publicWishlistPath(username: string, identifier: string): string {
  return `/${encodeURIComponent(username)}/${encodeURIComponent(identifier)}`;
}

/**
 * Absolute public URL. Every shared link opens the category view, which keeps
 * grouped collections readable for visitors who do not have the owner's
 * browser-scoped view preference.
 */
export function publicWishlistUrl(username: string, identifier: string): string {
  return `${siteConfig.url.replace(/\/$/, '')}${publicWishlistPath(username, identifier)}?view=category`;
}
