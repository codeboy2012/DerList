import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  providerRegistry: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
}));

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const {
  assertProviderGloballyEnabled,
  filterCatalogByGlobalPolicy,
  filterGloballyEnabledConfigs,
  getProviderGlobalStates,
  isProviderGloballyEnabled,
  isProviderEnabledByPolicy,
  ProviderGloballyDisabledError,
  setProviderGlobalEnabled,
} = await import('@/lib/providers/global-policy');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('global provider policy defaults', () => {
  it('treats a provider with no registry row as enabled', async () => {
    prismaMock.providerRegistry.findUnique.mockResolvedValue(null);

    await expect(isProviderGloballyEnabled('openai')).resolves.toBe(true);
    await expect(assertProviderGloballyEnabled('openai')).resolves.toBeUndefined();
  });

  it('treats an explicit enabled row as enabled', async () => {
    prismaMock.providerRegistry.findUnique.mockResolvedValue({ enabled: true });

    await expect(isProviderGloballyEnabled('openai')).resolves.toBe(true);
  });

  it('treats an explicit disabled row as disabled and throws a typed error', async () => {
    prismaMock.providerRegistry.findUnique.mockResolvedValue({ enabled: false });

    await expect(isProviderGloballyEnabled('openai')).resolves.toBe(false);
    await expect(assertProviderGloballyEnabled('openai')).rejects.toBeInstanceOf(
      ProviderGloballyDisabledError
    );
    await expect(assertProviderGloballyEnabled('openai')).rejects.toThrow(
      'OpenAI is currently disabled by the instance administrator.'
    );
  });

  it('builds a states map from explicit registry decisions', async () => {
    prismaMock.providerRegistry.findMany.mockResolvedValue([
      { providerId: 'openai', enabled: false },
      { providerId: 'brave', enabled: true },
    ]);

    const states = await getProviderGlobalStates();

    expect(states.get('openai')).toBe(false);
    expect(states.get('brave')).toBe(true);
    expect(isProviderEnabledByPolicy('openai', states)).toBe(false);
    expect(isProviderEnabledByPolicy('brave', states)).toBe(true);
    expect(isProviderEnabledByPolicy('keepa', states)).toBe(true);
  });

  it('filters catalog entries by the persisted states', () => {
    const states = new Map([
      ['openai', false],
      ['brave', true],
    ]);
    const entries = [{ id: 'openai' }, { id: 'brave' }, { id: 'keepa' }];

    expect(filterCatalogByGlobalPolicy(entries, states).map((entry) => entry.id)).toEqual([
      'brave',
      'keepa',
    ]);
  });

  it('filters configured providers by their provider IDs', async () => {
    prismaMock.providerRegistry.findMany.mockResolvedValue([{ providerId: 'brave' }]);

    const configs = [{ providerId: 'brave' }, { providerId: 'serpapi' }];
    const allowed = await filterGloballyEnabledConfigs(configs);

    expect(prismaMock.providerRegistry.findMany).toHaveBeenCalledWith({
      where: { enabled: false, providerId: { in: ['brave', 'serpapi'] } },
      select: { providerId: true },
    });
    expect(allowed).toEqual([{ providerId: 'serpapi' }]);
  });
});

describe('global provider mutations', () => {
  it('upserts a catalog provider as globally disabled', async () => {
    prismaMock.providerRegistry.upsert.mockResolvedValue({ providerId: 'openai', enabled: false });

    await setProviderGlobalEnabled('openai', false);

    expect(prismaMock.providerRegistry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { providerId: 'openai' },
        create: expect.objectContaining({
          providerId: 'openai',
          name: 'OpenAI',
          category: 'AI',
          enabled: false,
        }),
        update: expect.objectContaining({
          enabled: false,
          name: 'OpenAI',
          category: 'AI',
        }),
      })
    );
  });

  it('upserts a catalog provider as globally enabled', async () => {
    prismaMock.providerRegistry.upsert.mockResolvedValue({ providerId: 'brave', enabled: true });

    await setProviderGlobalEnabled('brave', true);

    expect(prismaMock.providerRegistry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { providerId: 'brave' },
        create: expect.objectContaining({ category: 'SHOPPING_SEARCH', enabled: true }),
        update: expect.objectContaining({ enabled: true }),
      })
    );
  });

  it('rejects provider IDs that are not in the catalog', async () => {
    await expect(setProviderGlobalEnabled('not-a-provider', false)).rejects.toThrow(
      'Unknown provider: not-a-provider'
    );
    expect(prismaMock.providerRegistry.upsert).not.toHaveBeenCalled();
  });
});
