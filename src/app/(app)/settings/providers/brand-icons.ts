/**
 * Provider brand marks.
 *
 * Only the product lookup providers DerList supports are listed here. The SVGs
 * live in /public/brand-icons so the picker never fetches a third-party CDN at
 * runtime.
 */

export interface ProviderBrandIconAsset {
  src: string;
  /** Monochrome mark that must be inverted to stay visible on the dark UI. */
  invert?: boolean;
}

export const PROVIDER_BRAND_ICONS: Record<string, ProviderBrandIconAsset> = {
  serpapi: { src: '/brand-icons/serpapi.png' },
  brave: { src: '/brand-icons/brave.svg' },
};
