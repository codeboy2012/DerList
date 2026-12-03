/**
 * Unified Providers Page
 *
 * All provider categories in one view with feature routing.
 */

import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getCrawl4AIConfig } from '@/lib/products/crawl4ai';
import { getCrawl4AIKeySummary } from '@/lib/products/crawl4ai-account-key';
import { DEFAULT_SELF_HOSTED_URL, loadCrawlerSettings } from '@/lib/products/crawl4ai-settings';
import { isProviderImplemented } from '@/lib/providers/capabilities';
import { AI_PROVIDERS, PRICE_PROVIDERS, SEARCH_PROVIDERS } from '@/lib/providers/registry/catalog';
import { Crawl4AIApiKey } from './Crawl4AIApiKey';
import { Crawl4AIStatus } from './Crawl4AIStatus';
import { FeatureRouting } from './FeatureRouting';
import { ProviderSettings } from './ProviderSettings';

export default async function ProvidersPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/auth/login');

  const providers = await prisma.providerConfiguration.findMany({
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
  });

  const serializedProviders = providers.map((p) => ({
    ...p,
    lastHealthCheck: p.lastHealthCheck?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  }));

  // Get feature routing
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { aiProviderConfig: true },
  });
  const config = (dbUser?.aiProviderConfig as Record<string, unknown>) ?? {};
  const routing = (config.featureRouting as Record<string, string>) ?? {};

  // Build available providers list from the authoritative catalog
  // Map catalog entries to the shape the client component expects
  // Only offer providers the factory can actually construct. Catalog entries
  // without an implementation are omitted instead of silently doing nothing.
  const availableProviders = [...AI_PROVIDERS, ...SEARCH_PROVIDERS, ...PRICE_PROVIDERS]
    .filter((entry) => isProviderImplemented(entry.category, entry.id))
    .map((entry) => ({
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
      openSource: entry.openSource,
      local: entry.local,
      setupHint: entry.setupHint,
    }));

  const crawl4ai = await getCrawl4AIConfig();
  const crawlerSettings = await loadCrawlerSettings().catch(() => null);
  const crawl4aiKey = await getCrawl4AIKeySummary(user.id).catch(() => ({
    hasKey: false,
    prefix: null,
    createdAt: null,
  }));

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

      {/* Per-account key for the shared self-hosted crawler */}
      <Crawl4AIApiKey
        hasKey={crawl4aiKey.hasKey}
        prefix={crawl4aiKey.prefix}
        endpoint={crawlerSettings?.selfHostedUrl || DEFAULT_SELF_HOSTED_URL}
      />

      {/* Feature Routing */}
      <FeatureRouting
        routing={routing}
        providers={serializedProviders.map((p) => ({
          id: p.providerId,
          name: p.name,
          category: p.category,
          enabled: p.enabled,
          lastStatus: p.lastStatus,
        }))}
      />

      {/* Provider Management */}
      <ProviderSettings providers={serializedProviders} availableProviders={availableProviders} />
    </div>
  );
}
