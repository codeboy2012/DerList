/**
 * Provider Manager
 *
 * Resolves the configured product search providers. DerList only needs one
 * category now: shopping search (SerpAPI, with Brave as a web-search fallback).
 */

import { ProviderRepository, type ProviderConfig } from '@/lib/repositories';
import { filterGloballyEnabledConfigs, isProviderGloballyEnabled } from './global-policy';
import { createBraveSearchProvider } from './search/brave';
import { createSerpApiProvider } from './serpapi';
import type { SearchProvider } from './types';

function createProviderFromConfig(config: ProviderConfig): SearchProvider | null {
  switch (config.providerId) {
    case 'serpapi':
      return createSerpApiProvider(config.config);
    case 'brave':
      return createBraveSearchProvider(config.config);
    default:
      return null;
  }
}

function isEnabled(config: ProviderConfig): boolean {
  return config.enabled !== false;
}

/**
 * The provider manager is intentionally search-only.
 */
export class ProviderManager {
  /**
   * All usable search providers for a user, in priority order. SerpAPI comes
   * first because it is the catalogue source for product data, sellers and
   * price history; Brave is used for web discovery/fallback.
   */
  async getSearchProviders(userId: string): Promise<SearchProvider[]> {
    const configs = await filterGloballyEnabledConfigs(
      (await ProviderRepository.listByCategory(userId, 'SHOPPING_SEARCH')).filter(isEnabled)
    );

    const ordered = [...configs].sort(
      (a, b) => Number(b.providerId === 'serpapi') - Number(a.providerId === 'serpapi')
    );

    const providers: SearchProvider[] = [];
    for (const config of ordered) {
      const provider = createProviderFromConfig(config);
      if (provider && provider.isAvailable()) providers.push(provider);
    }
    return providers;
  }

  async getSearchProvider(userId: string): Promise<SearchProvider | null> {
    const providers = await this.getSearchProviders(userId);
    return providers[0] ?? null;
  }

  /**
   * Instantiate a specific saved configuration. Used by the settings "Test"
   * action so it tests the selected provider rather than the first one.
   */
  async getProviderById(id: string, userId: string): Promise<SearchProvider | null> {
    const config = await ProviderRepository.findById(id, userId);
    if (!config || !config.enabled) return null;
    if (!(await isProviderGloballyEnabled(config.providerId))) return null;
    return createProviderFromConfig(config);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Singleton
// ─────────────────────────────────────────────────────────────────────────────

let instance: ProviderManager | null = null;

export function getProviderManager(): ProviderManager {
  if (!instance) {
    instance = new ProviderManager();
  }
  return instance;
}
