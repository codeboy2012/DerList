import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderManager } from '@/lib/providers';
import { ProviderRepository } from '@/lib/repositories';
import { ProviderSettingsService } from '@/lib/services/provider-settings';

const prismaMock = vi.hoisted(() => ({
  providerRegistry: {
    findUnique: vi.fn(),
  },
}));

vi.mock('@/lib/providers', () => ({ ProviderManager: class {} }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/repositories', () => ({
  ProviderRepository: {
    findById: vi.fn(),
    updateHealth: vi.fn(),
    clearDefault: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.providerRegistry.findUnique.mockResolvedValue(null);
});

const configuredProvider = {
  id: 'config-1',
  userId: 'user-1',
  category: 'SHOPPING_SEARCH' as const,
  providerId: 'serpapi',
  name: 'SerpAPI',
  enabled: true,
  priority: 0,
  isDefault: true,
  lastStatus: 'UNKNOWN',
  lastError: null,
  config: { apiKey: 'serp-key' },
  createdAt: new Date('2026-11-30T00:00:00.000Z'),
  updatedAt: new Date('2026-11-30T00:00:00.000Z'),
};

function createService(search: ReturnType<typeof vi.fn>) {
  const manager = {
    getProviderById: vi.fn().mockResolvedValue({ search }),
  };

  return {
    service: new ProviderSettingsService(manager as unknown as ProviderManager),
    search,
  };
}

describe('recommended Brave search default', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears the previous default and makes a new Brave config default', async () => {
    vi.mocked(ProviderRepository.create).mockResolvedValue({
      ...configuredProvider,
      category: 'SHOPPING_SEARCH',
      providerId: 'brave',
      name: 'Brave Search',
      isDefault: true,
    });

    const service = new ProviderSettingsService({} as ProviderManager);
    const result = await service.addProvider({
      userId: 'user-1',
      category: 'SHOPPING_SEARCH',
      providerId: 'brave',
      name: 'Brave Search',
      config: { apiKey: 'brave-key' },
    });

    expect(ProviderRepository.clearDefault).toHaveBeenCalledWith('user-1', 'SHOPPING_SEARCH');
    expect(ProviderRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ providerId: 'brave', isDefault: true })
    );
    expect(result.isDefault).toBe(true);
  });

  it('makes a newly added SerpAPI config the default immediately', async () => {
    vi.mocked(ProviderRepository.create).mockResolvedValue({
      ...configuredProvider,
      isDefault: true,
    });

    const service = new ProviderSettingsService({} as ProviderManager);
    await service.addProvider({
      userId: 'user-1',
      category: 'SHOPPING_SEARCH',
      providerId: 'serpapi',
      name: 'SerpAPI',
      config: { apiKey: 'serp-key' },
    });

    expect(ProviderRepository.clearDefault).toHaveBeenCalledWith('user-1', 'SHOPPING_SEARCH');
    expect(ProviderRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ providerId: 'serpapi', isDefault: true })
    );
  });
});

describe('provider config edits', () => {
  const braveProvider = {
    ...configuredProvider,
    category: 'SHOPPING_SEARCH' as const,
    providerId: 'brave',
    name: 'Brave Search',
    config: { apiKey: 'search-key', maxResults: '10' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ProviderRepository.findById).mockResolvedValue(braveProvider);
  });

  it('merges an Admin key without dropping the saved Search API key', async () => {
    vi.mocked(ProviderRepository.update).mockResolvedValue({
      ...braveProvider,
      config: { ...braveProvider.config, adminKey: 'admin-key' },
    });

    const service = new ProviderSettingsService({} as ProviderManager);
    await service.updateProvider('config-1', 'user-1', {
      config: { adminKey: 'admin-key' },
    });

    expect(ProviderRepository.update).toHaveBeenCalledWith('config-1', 'user-1', {
      config: { apiKey: 'search-key', maxResults: '10', adminKey: 'admin-key' },
    });
  });

  it('can clear the Admin key while keeping the Search key', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue({
      ...braveProvider,
      config: { ...braveProvider.config, adminKey: 'admin-key' },
    });
    vi.mocked(ProviderRepository.update).mockResolvedValue({
      ...braveProvider,
      config: { ...braveProvider.config, adminKey: '' },
    });

    const service = new ProviderSettingsService({} as ProviderManager);
    await service.updateProvider('config-1', 'user-1', { clearAdminKey: true });

    expect(ProviderRepository.update).toHaveBeenCalledWith('config-1', 'user-1', {
      config: { apiKey: 'search-key', maxResults: '10', adminKey: '' },
    });
  });

  it('ignores blank secret fields so a form cannot erase saved keys', async () => {
    vi.mocked(ProviderRepository.update).mockResolvedValue(braveProvider);

    const service = new ProviderSettingsService({} as ProviderManager);
    await service.updateProvider('config-1', 'user-1', {
      config: { apiKey: '   ', adminKey: '   ' },
    });

    expect(ProviderRepository.update).toHaveBeenCalledWith('config-1', 'user-1', {
      config: { apiKey: 'search-key', maxResults: '10' },
    });
  });

  it('returns only safe key-presence flags for the edit dialog', async () => {
    const service = new ProviderSettingsService({} as ProviderManager);
    const state = await service.getProviderEditState('config-1', 'user-1');

    expect(state).toEqual({
      id: 'config-1',
      providerId: 'brave',
      name: 'Brave Search',
      category: 'SHOPPING_SEARCH',
      hasApiKey: true,
      hasAdminKey: false,
    });
    expect(state).not.toHaveProperty('config');
  });
});

describe('global provider policy in provider settings', () => {
  it('refuses to add a provider that an administrator disabled', async () => {
    prismaMock.providerRegistry.findUnique.mockResolvedValue({ enabled: false });
    const service = new ProviderSettingsService({} as ProviderManager);

    await expect(
      service.addProvider({
        userId: 'user-1',
        category: 'SHOPPING_SEARCH',
        providerId: 'brave',
        name: 'Brave Search',
        config: { apiKey: 'brave-key' },
      })
    ).rejects.toThrow('Brave Search is currently disabled by the instance administrator.');

    expect(ProviderRepository.create).not.toHaveBeenCalled();
  });

  it('refuses to edit a provider that an administrator disabled', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue({
      ...configuredProvider,
      category: 'SHOPPING_SEARCH',
      providerId: 'brave',
      name: 'Brave Search',
    });
    prismaMock.providerRegistry.findUnique.mockResolvedValue({ enabled: false });
    const service = new ProviderSettingsService({} as ProviderManager);

    await expect(service.updateProvider('config-1', 'user-1', { enabled: true })).rejects.toThrow(
      'Brave Search is currently disabled by the instance administrator.'
    );

    expect(ProviderRepository.update).not.toHaveBeenCalled();
  });

  it('does not send a test request while the provider is globally disabled', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue(configuredProvider);
    prismaMock.providerRegistry.findUnique.mockResolvedValue({ enabled: false });
    const getProviderById = vi.fn();
    const service = new ProviderSettingsService({ getProviderById } as unknown as ProviderManager);

    const result = await service.testProvider('config-1', 'user-1');

    expect(result.success).toBe(false);
    expect(result.status).toBe('UNKNOWN');
    expect(result.message).toContain('disabled by the instance administrator');
    expect(getProviderById).not.toHaveBeenCalled();
  });

  it('still allows the provider when it is globally enabled', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue(configuredProvider);
    prismaMock.providerRegistry.findUnique.mockResolvedValue({ enabled: true });
    const { service, search } = createService(vi.fn().mockResolvedValue([]));

    const result = await service.testProvider('config-1', 'user-1');

    expect(result.success).toBe(true);
    expect(search).toHaveBeenCalledTimes(1);
  });
});

describe('account provider state in provider settings', () => {
  it('does not send a test request while the provider is disabled for the account', async () => {
    vi.mocked(ProviderRepository.findById).mockResolvedValue({
      ...configuredProvider,
      enabled: false,
    });
    const getProviderById = vi.fn();
    const service = new ProviderSettingsService({ getProviderById } as unknown as ProviderManager);

    const result = await service.testProvider('config-1', 'user-1');

    expect(result.success).toBe(false);
    expect(result.status).toBe('UNKNOWN');
    expect(result.message).toBe(
      'This provider is disabled for this account. Enable it before testing.'
    );
    expect(getProviderById).not.toHaveBeenCalled();
  });
});

describe('provider settings test action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ProviderRepository.findById).mockResolvedValue(configuredProvider);
    vi.mocked(ProviderRepository.updateHealth).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs a one-result product search and records sanitized diagnostics', async () => {
    const { service, search } = createService(
      vi.fn().mockResolvedValue([{ title: 'Wireless headphones', url: 'https://example.test' }])
    );

    const result = await service.testProvider('config-1', 'user-1');

    expect(search).toHaveBeenCalledWith('wireless headphones', { maxResults: 1 });
    expect(result.success).toBe(true);
    expect(result.message).toContain('Connected — 1 result');
    expect(result.logs?.join('\n')).toContain('Search returned 1 result(s).');
    expect(vi.mocked(ProviderRepository.updateHealth)).toHaveBeenCalledWith('config-1', true);
  });

  it('returns a timeout message and diagnostics when no result arrives', async () => {
    vi.useFakeTimers();

    const { service } = createService(vi.fn(() => new Promise<never>(() => {})));

    const pending = service.testProvider('config-1', 'user-1');
    await vi.advanceTimersByTimeAsync(20_000);
    const result = await pending;

    expect(result.success).toBe(false);
    expect(result.message).toBe('No reply within 20 seconds — the provider timed out.');
    expect(result.logs?.join('\n')).toContain('No reply within the timeout');
    // A slow reply is transient: the provider stays eligible for retries.
    expect(vi.mocked(ProviderRepository.updateHealth)).toHaveBeenCalledWith(
      'config-1',
      false,
      expect.any(String),
      'UNKNOWN'
    );
  });

  it('marks rate limits as transient instead of blocking the provider', async () => {
    const { service } = createService(
      vi.fn().mockRejectedValue(new Error('SerpAPI error (429): rate limit exceeded'))
    );

    const result = await service.testProvider('config-1', 'user-1');

    expect(result.success).toBe(false);
    expect(result.status).toBe('UNKNOWN');
    expect(vi.mocked(ProviderRepository.updateHealth)).toHaveBeenCalledWith(
      'config-1',
      false,
      expect.stringContaining('429'),
      'UNKNOWN'
    );
  });

  it('redacts API keys from provider error diagnostics', async () => {
    const { service } = createService(
      vi
        .fn()
        .mockRejectedValue(
          new Error('SerpAPI error (401): {"error":"Invalid API key","api_key":"secret123456"}')
        )
    );

    const result = await service.testProvider('config-1', 'user-1');
    const diagnostics = result.logs?.join('\n') ?? '';

    expect(result.success).toBe(false);
    expect(result.status).toBe('UNHEALTHY');
    expect(diagnostics).toContain('[redacted]');
    expect(diagnostics).not.toContain('secret123456');
    expect(vi.mocked(ProviderRepository.updateHealth)).toHaveBeenCalledWith(
      'config-1',
      false,
      expect.any(String),
      'UNHEALTHY'
    );
  });
});
