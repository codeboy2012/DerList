import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentUser } from '@/lib/auth';
import { ProviderGloballyDisabledError } from '@/lib/providers/global-policy';
import { createServices } from '@/lib/services/create';
import { GET, POST } from '@/app/api/providers/route';

const prismaMock = vi.hoisted(() => ({
  providerRegistry: {
    findMany: vi.fn(),
  },
}));

const servicesMock = vi.hoisted(() => ({
  getUserProviders: vi.fn(),
  addProvider: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/services/create', () => ({
  createServices: vi.fn(() => ({ providerSettings: servicesMock })),
}));

const serpapiConfig = {
  id: 'config-serpapi',
  userId: 'user-1',
  category: 'SHOPPING_SEARCH' as const,
  providerId: 'serpapi',
  name: 'SerpAPI',
  enabled: true,
  priority: 1,
  isDefault: true,
  lastStatus: 'HEALTHY',
  lastError: null,
  config: { apiKey: 'secret-serpapi-key' },
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const braveConfig = {
  ...serpapiConfig,
  id: 'config-brave',
  category: 'SHOPPING_SEARCH' as const,
  providerId: 'brave',
  name: 'Brave Search',
  priority: 2,
  isDefault: false,
  config: { apiKey: 'secret-brave-key' },
};

function addRequest(body: unknown) {
  return new Request('http://derlist.test/api/providers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user-1' } as never);
  vi.mocked(createServices).mockReturnValue({ providerSettings: servicesMock } as never);
  servicesMock.getUserProviders.mockResolvedValue([serpapiConfig, braveConfig]);
  prismaMock.providerRegistry.findMany.mockResolvedValue([
    { providerId: 'serpapi', enabled: false },
  ]);
});

describe('GET /api/providers with global policy', () => {
  it('marks a globally disabled configured provider without exposing secrets', async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.providers).toEqual([
      expect.objectContaining({ providerId: 'serpapi', globallyDisabled: true }),
      expect.objectContaining({ providerId: 'brave', globallyDisabled: false }),
    ]);
    expect(JSON.stringify(body)).not.toContain('secret-serpapi-key');
    expect(JSON.stringify(body)).not.toContain('secret-brave-key');
    expect(body.providers[0]).not.toHaveProperty('config');
  });
});

describe('POST /api/providers with global policy', () => {
  it('returns 403 when the provider was disabled by an administrator', async () => {
    servicesMock.addProvider.mockRejectedValue(new ProviderGloballyDisabledError('serpapi'));

    const response = await POST(
      addRequest({
        providerId: 'serpapi',
        category: 'SHOPPING_SEARCH',
        name: 'SerpAPI',
        config: { apiKey: 'key' },
      })
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe('SerpAPI is currently disabled by the instance administrator.');
    expect(servicesMock.addProvider).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', providerId: 'serpapi' })
    );
  });
});
