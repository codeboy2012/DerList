/**
 * Provider capability registry.
 *
 * Only providers the factory can actually construct are advertised to users.
 */

export type ImplementedProviderCategory = 'search';

export const IMPLEMENTED_PROVIDER_IDS: Record<ImplementedProviderCategory, ReadonlySet<string>> = {
  search: new Set(['serpapi', 'brave']),
};

export function isProviderImplemented(category: string, providerId: string): boolean {
  if (category !== 'search') return false;
  return IMPLEMENTED_PROVIDER_IDS.search.has(providerId);
}
