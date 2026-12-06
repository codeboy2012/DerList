import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  providerConfiguration: {
    groupBy: vi.fn(),
  },
  providerUsage: {
    groupBy: vi.fn(),
  },
  providerRegistry: {
    findMany: vi.fn(),
  },
}));

vi.mock('@/lib/auth', () => ({
  requireAdmin: async () => ({ id: 'admin-1', role: 'ADMIN' }),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/site-config', () => ({
  siteConfig: { name: 'DerList' },
}));
vi.mock('@/lib/providers/registry/metrics', () => ({
  getAllMetrics: () => [
    {
      providerId: 'openai',
      totalRequests: 12,
      successfulRequests: 11,
      failedRequests: 1,
      averageLatencyMs: 420,
      p95LatencyMs: 800,
      lastRequestAt: new Date('2026-12-05T12:00:00.000Z'),
      lastErrorAt: null,
      lastError: null,
      circuitState: 'open',
    },
  ],
}));
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ href, children }: { href?: string; children?: ReactNode }) =>
      createElement('a', { href }, children),
  };
});

const { default: AdminProvidersPage } = await import('@/app/admin/providers/page');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.providerRegistry.findMany.mockResolvedValue([]);
});

describe('admin provider administration', () => {
  it('renders catalog, configuration and usage health instead of the placeholder', async () => {
    prismaMock.providerRegistry.findMany.mockResolvedValue([
      { providerId: 'openai', enabled: false },
      { providerId: 'brave', enabled: true },
    ]);
    prismaMock.providerConfiguration.groupBy.mockImplementation(
      async ({ by }: { by: string[] }) => {
        if (by.includes('userId')) return [{ userId: 'user-1' }];
        return [
          {
            providerId: 'openai',
            enabled: true,
            lastStatus: 'HEALTHY',
            _count: { _all: 2 },
          },
          {
            providerId: 'retired-provider',
            enabled: false,
            lastStatus: 'UNHEALTHY',
            _count: { _all: 1 },
          },
        ];
      }
    );
    prismaMock.providerUsage.groupBy.mockResolvedValue([
      {
        providerId: 'openai',
        success: true,
        _count: { _all: 10 },
        _sum: { tokensUsed: 1200, estimatedCost: 0.42 },
        _max: { createdAt: new Date('2026-12-05T12:00:00.000Z') },
      },
      {
        providerId: 'openai',
        success: false,
        _count: { _all: 2 },
        _sum: { tokensUsed: 0, estimatedCost: 0 },
        _max: { createdAt: new Date('2026-12-05T12:01:00.000Z') },
      },
    ]);

    const html = renderToStaticMarkup(
      await AdminProvidersPage({ searchParams: Promise.resolve({}) })
    );

    expect(html).toContain('Provider Administration');
    expect(html).toContain('OpenAI');
    expect(html).toContain('83.3% successful');
    expect(html).toContain('Provider attention needed');
    expect(html).toContain('retired-provider');
    expect(html).toContain('Global availability controls');
    expect(html).toContain('Globally disabled');
    expect(html).toContain('Enable globally');
    expect(html).toContain('Disable globally');
    expect(html).not.toContain('Admin provider management is being rebuilt');
  });

  it('normalizes duplicate q and category values instead of crashing', async () => {
    prismaMock.providerConfiguration.groupBy.mockResolvedValue([]);
    prismaMock.providerUsage.groupBy.mockResolvedValue([]);

    const html = renderToStaticMarkup(
      await AdminProvidersPage({
        searchParams: Promise.resolve({
          q: ['keepa', 'openai'],
          category: ['price', 'ai'],
        }),
      })
    );

    expect(html).toContain('Keepa');
    expect(html).not.toContain('OpenAI');
    expect(html).not.toContain('Brave Search');
  });

  it('filters the catalog by category and search query', async () => {
    prismaMock.providerRegistry.findMany.mockResolvedValue([
      { providerId: 'keepa', enabled: false },
    ]);
    prismaMock.providerConfiguration.groupBy.mockResolvedValue([]);
    prismaMock.providerUsage.groupBy.mockResolvedValue([]);

    const html = renderToStaticMarkup(
      await AdminProvidersPage({
        searchParams: Promise.resolve({ category: 'price', q: 'keepa' }),
      })
    );

    expect(html).toContain('Keepa');
    expect(html).toContain('Enable globally');
    expect(html).not.toContain('OpenAI');
    expect(html).not.toContain('Brave Search');
  });
});
