import { describe, expect, it } from 'vitest';
import { IMPLEMENTED_PROVIDER_IDS, isProviderImplemented } from '@/lib/providers/capabilities';
import { SEARCH_PROVIDERS } from '@/lib/providers/registry/catalog';

describe('provider capability registry', () => {
  it('marks the product search providers as implemented', () => {
    expect(isProviderImplemented('search', 'serpapi')).toBe(true);
    expect(isProviderImplemented('search', 'brave')).toBe(true);
  });

  it('does not advertise removed AI or price providers', () => {
    expect(isProviderImplemented('ai', 'openrouter')).toBe(false);
    expect(isProviderImplemented('price', 'keepa')).toBe(false);
    expect(isProviderImplemented('search', 'walmart')).toBe(false);
  });

  it('has no implemented provider that is missing from the catalog', () => {
    const catalogIds = new Set(SEARCH_PROVIDERS.map((entry) => entry.id));

    for (const id of IMPLEMENTED_PROVIDER_IDS.search) {
      expect(catalogIds.has(id), `search:${id}`).toBe(true);
    }
  });

  it('exposes every implemented catalog entry through the settings filter', () => {
    const visible = SEARCH_PROVIDERS.filter((entry) =>
      isProviderImplemented(entry.category, entry.id)
    );

    expect(visible.map((entry) => entry.id).sort()).toEqual(['brave', 'serpapi']);
  });
});
