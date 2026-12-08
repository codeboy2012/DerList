import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  filterGloballyEnabledConfigs,
  isProviderGloballyEnabled,
} from '@/lib/providers/global-policy';
import { ProviderManager } from '@/lib/providers/manager';
import { createBraveSearchProvider } from '@/lib/providers/search/brave';
import { createSerpApiProvider } from '@/lib/providers/serpapi';
import { ProviderRepository } from '@/lib/repositories';

vi.mock('@/lib/repositories', () => ({
  ProviderRepository: {
    listByCategory: vi.fn(),
    findById: vi.fn(),
  },
}));
vi.mock('@/lib/providers/global-policy', () => ({
  filterGloballyEnabledConfigs: vi.fn(),
  isProviderGloballyEnabled: vi.fn(),
}));
vi.mock('@/lib/providers/search/brave', () => ({
  createBraveSearchProvider: vi.fn(),
}));
vi.mock('@/lib/providers/serpapi', () => ({
  createSerpApiProvider: vi.fn(),
}));

const braveConfig = {
  id: 'brave-config',
  userId: 'user-1',
  category: 'SHOPPING_SEARCH' as const,
  providerId: 'brave',
  name: 'Brave Search',
  enabled: true,
  priority: 1,
  isDefault: true,
  lastStatus: 'UNKNOWN' as const,
  lastError: null,
  config: { apiKey: 'search-key' },
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const serpConfig = {
  ...braveConfig,
  id: 'serp-config',
  providerId: 'serpapi',
  name: 'SerpAPI',
  priority: 2,
  isDefault: false,
  config: { apiKey: 'serp-key' },
};

const disabledSerpConfig = {
  ...serpConfig,
  enabled: false,
};

const braveProvider = {
  id: 'brave',
  name: 'Brave Search',
  category: 'search',
  search: vi.fn(),
  isAvailable: () => true,
};

const serpProvider = {
  id: 'serpapi',
  name: 'SerpAPI',
  category: 'search',
  search: vi.fn(),
  isAvailable: () => true,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(filterGloballyEnabledConfigs).mockImplementation(async (configs) => configs);
  vi.mocked(isProviderGloballyEnabled).mockResolvedValue(true);
  vi.mocked(ProviderRepository.listByCategory).mockResolvedValue([braveConfig, serpConfig]);
  vi.mocked(createBraveSearchProvider).mockReturnValue(braveProvider as never);
  vi.mocked(createSerpApiProvider).mockReturnValue(serpProvider as never);
});

describe('ProviderManager global policy', () => {
  it('lists all configured providers when the operator has not disabled any', async () => {
    const manager = new ProviderManager();

    const providers = await manager.getSearchProviders('user-1');

    expect(providers.map((provider) => provider.id)).toEqual(['serpapi', 'brave']);
    expect(filterGloballyEnabledConfigs).toHaveBeenCalledWith([braveConfig, serpConfig]);
  });

  it('omits an account-disabled provider from the listing', async () => {
    vi.mocked(ProviderRepository.listByCategory).mockResolvedValue([
      braveConfig,
      disabledSerpConfig,
    ]);
    const manager = new ProviderManager();

    const providers = await manager.getSearchProviders('user-1');

    expect(providers.map((provider) => provider.id)).toEqual(['brave']);
    expect(filterGloballyEnabledConfigs).toHaveBeenCalledWith([braveConfig]);
    expect(createSerpApiProvider).not.toHaveBeenCalled();
  });

  it('removes a globally disabled provider before constructing it', async () => {
    vi.mocked(filterGloballyEnabledConfigs).mockResolvedValue([serpConfig]);
    const manager = new ProviderManager();

    const providers = await manager.getSearchProviders('user-1');

    expect(providers.map((provider) => provider.id)).toEqual(['serpapi']);
    expect(createBraveSearchProvider).not.toHaveBeenCalled();
  });

  it('does not resolve a globally disabled provider by configuration id', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue(braveConfig);
    vi.mocked(isProviderGloballyEnabled).mockResolvedValue(false);
    const manager = new ProviderManager();

    const provider = await manager.getProviderById('brave-config', 'user-1');

    expect(provider).toBeNull();
    expect(createBraveSearchProvider).not.toHaveBeenCalled();
  });

  it('does not resolve an account-disabled provider by configuration id', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue({
      ...braveConfig,
      enabled: false,
    });
    const manager = new ProviderManager();

    const provider = await manager.getProviderById('brave-config', 'user-1');

    expect(provider).toBeNull();
    expect(isProviderGloballyEnabled).not.toHaveBeenCalled();
    expect(createBraveSearchProvider).not.toHaveBeenCalled();
  });

  it('resolves the same provider when it is globally enabled', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue(braveConfig);
    const manager = new ProviderManager();

    const provider = await manager.getProviderById('brave-config', 'user-1');

    expect(provider).toBe(braveProvider);
    expect(createBraveSearchProvider).toHaveBeenCalledWith(braveConfig.config);
  });
});
