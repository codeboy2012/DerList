/**
 * Unified Providers Page
 *
 * All provider categories in one view with feature routing.
 */

import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getCrawl4AIConfig } from '@/lib/products/crawl4ai';
import { loadCrawlerSettings } from '@/lib/products/crawl4ai-settings';
import { isProviderImplemented } from '@/lib/providers/capabilities';
import {
  filterCatalogByGlobalPolicy,
  getProviderGlobalStates,
  isProviderEnabledByPolicy,
} from '@/lib/providers/global-policy';
import { AI_PROVIDERS, PRICE_PROVIDERS, SEARCH_PROVIDERS } from '@/lib/providers/registry/catalog';
import { Crawl4AIStatus } from './Crawl4AIStatus';
import { FeatureRouting } from './FeatureRouting';
import { ProviderSettings } from './ProviderSettings';

export default async function ProvidersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/auth/login');

  const [providers, dbUser, globalStates] = await Promise.all([
    prisma.providerConfiguration.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        providerId: true,
        name: true,
        category: true,
        enabled: true,
        priority: true,
        isDefault: true,
        lastStatus: true,
        lastError: true,
        lastHealthCheck: true,
        createdAt: true,
      },
      orderBy: [{ category: 'asc' }, { priority: 'asc' }],
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { aiProviderConfig: true },
    }),
    getProviderGlobalStates(),
  ]);

  // Brave is the recommended shopping provider and is treated as the default
  // by ProviderManager even for older rows that predate the default flag.
  const braveSearchProvider = providers.find(
    (provider) => provider.category === 'SHOPPING_SEARCH' && provider.providerId === 'brave'
  );
  const serializedProviders = providers.map((p) => ({
    ...p,
    isDefault: braveSearchProvider ? p.id === braveSearchProvider.id : p.isDefault,
    globallyDisabled: !isProviderEnabledByPolicy(p.providerId, globalStates),
    lastHealthCheck: p.lastHealthCheck?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  }));

  // Get feature routing
  const config = (dbUser?.aiProviderConfig as Record<string, unknown>) ?? {};
  const routing = (config.featureRouting as Record<string, string>) ?? {};

  // Build available providers list from the authoritative catalog
  // Map catalog entries to the shape the client component expects
  // Only offer providers the factory can actually construct. Catalog entries
  // without an implementation are omitted instead of silently doing nothing.
  const availableProviders = filterCatalogByGlobalPolicy(
    [...AI_PROVIDERS, ...SEARCH_PROVIDERS, ...PRICE_PROVIDERS].filter((entry) =>
      isProviderImplemented(entry.category, entry.id)
    ),
    globalStates
  ).map((entry) => ({
    id: entry.id,
    name: entry.name,
    category:
      entry.category === 'ai' ? 'AI' : entry.category === 'search' ? 'SHOPPING_SEARCH' : 'PRICE',
    description: entry.description,
    fields: [
      ...entry.requiredConfig.map((f) => ({
        name: f.key,
        label: f.label,
        type: f.type,
        placeholder: f.placeholder,
        required: true,
      })),
      ...(entry.optionalConfig ?? []).map((f) => ({
        name: f.key,
        label: f.label,
        type: f.type === 'select' ? 'text' : f.type,
        placeholder: f.placeholder ?? (f.options ? f.options[0] : undefined),
        required: false,
      })),
    ],
    website: entry.website,
    apiKeyUrl: entry.apiKeyUrl,
    free: entry.free,
    freeTier: entry.freeTier,
    recommended: entry.recommended,
    openSource: entry.openSource,
    local: entry.local,
    setupHint: entry.setupHint,
  }));

  const crawl4ai = await getCrawl4AIConfig();
  const crawlerSettings = await loadCrawlerSettings().catch(() => null);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold">Providers</h1>
        <p className="text-muted-foreground mt-1">
          Manage AI, search, and price tracking services. Choose which provider powers each feature.
        </p>
      </div>

      {/* Crawl4AI status */}
      <Crawl4AIStatus
        configured={Boolean(crawl4ai)}
        mode={crawl4ai?.mode ?? null}
        canManage={user.role === 'OWNER'}
        provider={crawlerSettings?.provider ?? crawl4ai?.mode ?? 'self-hosted'}
        selfHostedUrl={crawlerSettings?.selfHostedUrl ?? ''}
        hasSelfHostedApiKey={Boolean(crawlerSettings?.selfHostedApiKey)}
        hasCloudApiKey={Boolean(crawlerSettings?.cloudApiKey)}
      />

      {/* Feature Routing */}
      <FeatureRouting
        routing={routing}
        providers={serializedProviders.map((p) => ({
          id: p.providerId,
          name: p.name,
          category: p.category,
          enabled: p.enabled,
          globallyDisabled: p.globallyDisabled,
          lastStatus: p.lastStatus,
        }))}
      />

      {/* Provider Management */}
      <ProviderSettings providers={serializedProviders} availableProviders={availableProviders} />
    </div>
  );
}
