/**
 * Product Lookup Providers
 *
 * SerpAPI supplies product data, every seller and price history. Brave is an
 * optional web-search fallback for discovery and suggestions.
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
import { SEARCH_PROVIDERS } from '@/lib/providers/registry/catalog';
import { Crawl4AIStatus } from './Crawl4AIStatus';
import { ProviderSettings } from './ProviderSettings';

export default async function ProvidersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/auth/login');

  const [providers, globalStates] = await Promise.all([
    prisma.providerConfiguration.findMany({
      where: { userId: user.id, category: 'SHOPPING_SEARCH' },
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
      orderBy: [{ priority: 'asc' }],
    }),
    getProviderGlobalStates(),
  ]);

  const serializedProviders = providers.map((provider) => ({
    ...provider,
    globallyDisabled: !isProviderEnabledByPolicy(provider.providerId, globalStates),
    lastHealthCheck: provider.lastHealthCheck?.toISOString() ?? null,
    createdAt: provider.createdAt.toISOString(),
  }));

  // Only offer providers the factory can actually construct.
  const availableProviders = filterCatalogByGlobalPolicy(
    SEARCH_PROVIDERS.filter((entry) => isProviderImplemented(entry.category, entry.id)),
    globalStates
  ).map((entry) => ({
    id: entry.id,
    name: entry.name,
    category: 'SHOPPING_SEARCH',
    description: entry.description,
    fields: [
      ...entry.requiredConfig.map((field) => ({
        name: field.key,
        label: field.label,
        type: field.type,
        placeholder: field.placeholder,
        required: true,
      })),
      ...(entry.optionalConfig ?? []).map((field) => ({
        name: field.key,
        label: field.label,
        type: field.type === 'select' ? 'text' : field.type,
        placeholder: field.placeholder ?? (field.options ? field.options[0] : undefined),
        required: false,
      })),
    ],
    website: entry.website,
    apiKeyUrl: entry.apiKeyUrl,
    free: entry.free,
    freeTier: entry.freeTier,
    recommended: entry.recommended,
    setupHint: entry.setupHint,
  }));

  const crawl4ai = await getCrawl4AIConfig();
  const crawlerSettings = await loadCrawlerSettings().catch(() => null);
  const selfHostedUrl =
    crawlerSettings?.selfHostedUrl ?? (crawl4ai?.mode === 'self-hosted' ? crawl4ai.baseUrl : '');
  const hasSelfHostedApiKey = Boolean(
    crawlerSettings?.selfHostedApiKey ?? (crawl4ai?.mode === 'self-hosted' ? crawl4ai.apiKey : null)
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Product Lookup Providers</h1>
        <p className="text-muted-foreground mt-1">
          Connect SerpAPI to pull product data, images, every seller and price history. Brave Search
          is an optional web-search fallback for discovery and suggestions.
        </p>
      </div>

      <Crawl4AIStatus
        configured={Boolean(crawl4ai)}
        mode={crawl4ai?.mode ?? null}
        canManage={user.role === 'OWNER'}
        provider={crawlerSettings?.provider ?? crawl4ai?.mode ?? 'self-hosted'}
        selfHostedUrl={selfHostedUrl}
        hasSelfHostedApiKey={hasSelfHostedApiKey}
        hasCloudApiKey={Boolean(crawlerSettings?.cloudApiKey)}
      />

      <ProviderSettings providers={serializedProviders} availableProviders={availableProviders} />
    </div>
  );
}
