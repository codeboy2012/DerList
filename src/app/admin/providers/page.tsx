import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Gauge,
  Power,
  Search,
  Users,
} from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { isProviderImplemented } from '@/lib/providers/capabilities';
import { getProviderGlobalStates, isProviderEnabledByPolicy } from '@/lib/providers/global-policy';
import {
  ALL_PROVIDERS,
  PROVIDER_COUNTS,
  type CatalogEntry,
} from '@/lib/providers/registry/catalog';
import { getAllMetrics } from '@/lib/providers/registry/metrics';
import type { ProviderMetrics } from '@/lib/providers/registry/types';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { setProviderGlobalEnabledAction } from './actions';

export const metadata: Metadata = {
  title: `API Providers — ${siteConfig.name} Admin`,
};

const USAGE_WINDOW_DAYS = 30;

const CATEGORY_ORDER = ['ai', 'search', 'price'] as const;
type CatalogCategory = (typeof CATEGORY_ORDER)[number];
type CategoryFilter = 'all' | CatalogCategory;

const CATEGORY_META: Record<
  CatalogCategory,
  {
    label: string;
    description: string;
    icon: typeof Bot;
  }
> = {
  ai: {
    label: 'AI models',
    description: 'Chat, vision, product identification and assistant providers.',
    icon: Bot,
  },
  search: {
    label: 'Shopping search',
    description: 'Product discovery, lookup and web search providers.',
    icon: Search,
  },
  price: {
    label: 'Price tracking',
    description: 'Price history and monitoring providers.',
    icon: DollarSign,
  },
};

type SearchParam = string | string[] | undefined;

interface PageProps {
  searchParams: Promise<{ q?: SearchParam; category?: SearchParam }>;
}

/** Next.js exposes duplicate query keys as arrays; use the first value. */
function firstSearchParam(value: SearchParam): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

interface ProviderStats {
  configured: number;
  enabled: number;
  unhealthy: number;
  requests: number;
  successes: number;
  tokens: number;
  estimatedCost: number;
  lastUsedAt: Date | null;
}

function emptyStats(): ProviderStats {
  return {
    configured: 0,
    enabled: 0,
    unhealthy: 0,
    requests: 0,
    successes: 0,
    tokens: 0,
    estimatedCost: 0,
    lastUsedAt: null,
  };
}

function categoryOf(entry: CatalogEntry): CatalogCategory {
  return CATEGORY_ORDER.includes(entry.category as CatalogCategory)
    ? (entry.category as CatalogCategory)
    : 'ai';
}

function isCategoryFilter(value: string | undefined): value is CategoryFilter {
  return value === 'all' || CATEGORY_ORDER.includes(value as CatalogCategory);
}

function filterHref(category: CategoryFilter, query: string): string {
  const params = new URLSearchParams();
  if (category !== 'all') params.set('category', category);
  if (query) params.set('q', query);
  const suffix = params.toString();
  return suffix ? `/admin/providers?${suffix}` : '/admin/providers';
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

export default async function AdminProvidersPage({ searchParams }: PageProps) {
  await requireAdmin();

  const params = await searchParams;
  const query = (firstSearchParam(params.q) ?? '').trim();
  const category = firstSearchParam(params.category);
  const categoryFilter = isCategoryFilter(category) ? category : 'all';
  const since = new Date();
  since.setDate(since.getDate() - USAGE_WINDOW_DAYS);

  const [configurationGroups, configuredUsers, usageGroups, metrics, globalStates] =
    await Promise.all([
      prisma.providerConfiguration.groupBy({
        by: ['providerId', 'enabled', 'lastStatus'],
        _count: { _all: true },
      }),
      prisma.providerConfiguration.groupBy({ by: ['userId'] }),
      prisma.providerUsage.groupBy({
        by: ['providerId', 'success'],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
        _sum: { tokensUsed: true, estimatedCost: true },
        _max: { createdAt: true },
      }),
      Promise.resolve(getAllMetrics()),
      getProviderGlobalStates(),
    ]);

  const statsByProvider = new Map<string, ProviderStats>();
  const statsFor = (providerId: string): ProviderStats => {
    let stats = statsByProvider.get(providerId);
    if (!stats) {
      stats = emptyStats();
      statsByProvider.set(providerId, stats);
    }
    return stats;
  };

  let totalConfigurations = 0;
  let enabledConfigurations = 0;
  let unhealthyConfigurations = 0;

  for (const group of configurationGroups) {
    const count = group._count._all;
    const stats = statsFor(group.providerId);
    stats.configured += count;
    totalConfigurations += count;
    if (group.enabled) {
      stats.enabled += count;
      enabledConfigurations += count;
    }
    if (group.lastStatus === 'UNHEALTHY') {
      stats.unhealthy += count;
      unhealthyConfigurations += count;
    }
  }

  let totalRequests = 0;
  let successfulRequests = 0;

  for (const group of usageGroups) {
    const count = group._count._all;
    const stats = statsFor(group.providerId);
    stats.requests += count;
    totalRequests += count;
    if (group.success) {
      stats.successes += count;
      successfulRequests += count;
    }
    stats.tokens += group._sum.tokensUsed ?? 0;
    stats.estimatedCost += Number(group._sum.estimatedCost ?? 0);
    const lastUsedAt = group._max.createdAt;
    if (lastUsedAt && (!stats.lastUsedAt || lastUsedAt > stats.lastUsedAt)) {
      stats.lastUsedAt = lastUsedAt;
    }
  }

  const metricsByProvider = new Map(metrics.map((metric) => [metric.providerId, metric]));
  const openCircuits = metrics.filter((metric) => metric.circuitState === 'open').length;
  const implementedCount = ALL_PROVIDERS.filter((entry) =>
    isProviderImplemented(entry.category, entry.id)
  ).length;
  const globallyDisabledCount = ALL_PROVIDERS.filter(
    (entry) => !isProviderEnabledByPolicy(entry.id, globalStates)
  ).length;
  const catalogProviderIds = new Set(ALL_PROVIDERS.map((entry) => entry.id));
  const uncataloguedConfigured = [
    ...new Set(configurationGroups.map((group) => group.providerId)),
  ].filter((providerId) => !catalogProviderIds.has(providerId));

  const normalizedQuery = query.toLowerCase();
  const visibleProviders = ALL_PROVIDERS.filter((entry) => {
    if (categoryFilter !== 'all' && categoryOf(entry) !== categoryFilter) return false;
    if (!normalizedQuery) return true;
    return [entry.name, entry.id, entry.description, entry.category]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  });

  const successRate = totalRequests > 0 ? (successfulRequests / totalRequests) * 100 : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-foreground text-xl font-semibold">Provider Administration</h1>
        <p className="text-muted-foreground text-sm">
          Instance-wide provider catalog, availability controls, configuration coverage and usage
          health for the last {USAGE_WINDOW_DAYS} days.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Provider catalog"
          value={formatCount(ALL_PROVIDERS.length)}
          note={`${implementedCount} configurable · ${globallyDisabledCount} disabled globally`}
          icon={<Gauge className="h-4 w-4" aria-hidden />}
        />
        <SummaryCard
          label="Configurations"
          value={formatCount(totalConfigurations)}
          note={`${formatCount(enabledConfigurations)} enabled`}
          icon={<CheckCircle2 className="h-4 w-4" aria-hidden />}
        />
        <SummaryCard
          label="Accounts using providers"
          value={formatCount(configuredUsers.length)}
          note="At least one provider configured"
          icon={<Users className="h-4 w-4" aria-hidden />}
        />
        <SummaryCard
          label={`Requests (${USAGE_WINDOW_DAYS}d)`}
          value={formatCount(totalRequests)}
          note={
            successRate === null ? 'No usage recorded' : `${successRate.toFixed(1)}% successful`
          }
          icon={<Activity className="h-4 w-4" aria-hidden />}
        />
      </div>

      {globallyDisabledCount > 0 && (
        <div className="border-border bg-surface flex items-start gap-3 rounded-lg border px-4 py-3">
          <Power className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="text-xs leading-relaxed">
            <p className="text-foreground font-medium">Global availability controls</p>
            <p className="text-muted-foreground mt-0.5">
              {globallyDisabledCount} provider{globallyDisabledCount === 1 ? ' is' : 's are'}{' '}
              disabled for every account. Existing configurations are kept, but users cannot add or
              use {globallyDisabledCount === 1 ? 'it' : 'them'} until you enable{' '}
              {globallyDisabledCount === 1 ? 'it' : 'them'} again.
            </p>
          </div>
        </div>
      )}

      {(unhealthyConfigurations > 0 || openCircuits > 0) && (
        <div className="border-warning/30 bg-warning/5 flex items-start gap-3 rounded-lg border px-4 py-3">
          <AlertTriangle className="text-warning mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="text-xs leading-relaxed">
            <p className="text-warning font-medium">Provider attention needed</p>
            <p className="text-muted-foreground mt-0.5">
              {unhealthyConfigurations > 0 && (
                <>
                  {unhealthyConfigurations} configuration
                  {unhealthyConfigurations === 1 ? ' is' : 's are'} marked unhealthy.
                </>
              )}
              {unhealthyConfigurations > 0 && openCircuits > 0 ? ' ' : null}
              {openCircuits > 0 && (
                <>
                  {openCircuits} live circuit{openCircuits === 1 ? ' is' : 's are'} open.
                </>
              )}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form action="/admin/providers" method="get" className="flex flex-1 gap-2">
          {categoryFilter !== 'all' && (
            <input type="hidden" name="category" value={categoryFilter} />
          )}
          <div className="relative flex-1">
            <Search
              className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              name="q"
              type="search"
              defaultValue={query}
              placeholder="Search providers by name, ID, or category..."
              className="border-border bg-surface text-foreground placeholder:text-muted focus-visible:ring-ring focus-visible:ring-offset-background flex h-10 w-full rounded-lg border py-2 pr-3 pl-9 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              aria-label="Search providers"
            />
          </div>
          <Button type="submit" variant="secondary" size="md">
            Search
          </Button>
        </form>

        <div className="border-border bg-surface flex flex-wrap gap-1 rounded-lg border p-1">
          <CategoryLink
            href={filterHref('all', query)}
            label="All"
            count={PROVIDER_COUNTS.total}
            active={categoryFilter === 'all'}
          />
          {CATEGORY_ORDER.map((category) => (
            <CategoryLink
              key={category}
              href={filterHref(category, query)}
              label={CATEGORY_META[category].label}
              count={PROVIDER_COUNTS[category]}
              active={categoryFilter === category}
            />
          ))}
        </div>
      </div>

      {visibleProviders.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
            <Search className="text-muted-foreground/40 h-8 w-8" aria-hidden />
            <p className="text-foreground text-sm font-medium">No providers match</p>
            <p className="text-muted-foreground text-xs">
              Try a different search or clear the category filter.
            </p>
            <Link href="/admin/providers" className="text-accent mt-1 text-xs hover:underline">
              Clear filters
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-8">
          {CATEGORY_ORDER.map((category) => {
            const providers = visibleProviders.filter((entry) => categoryOf(entry) === category);
            if (providers.length === 0) return null;
            const meta = CATEGORY_META[category];
            const Icon = meta.icon;

            return (
              <section key={category} className="flex flex-col gap-3">
                <div className="border-border flex items-center gap-3 border-b pb-2">
                  <span className="bg-surface text-accent flex h-8 w-8 items-center justify-center rounded-md">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-foreground text-sm font-semibold">
                      {meta.label}{' '}
                      <span className="text-muted-foreground font-normal">
                        ({providers.length})
                      </span>
                    </h2>
                    <p className="text-muted-foreground text-xs">{meta.description}</p>
                  </div>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  {providers.map((entry) => (
                    <ProviderAdminCard
                      key={entry.id}
                      entry={entry}
                      stats={statsByProvider.get(entry.id) ?? emptyStats()}
                      metrics={metricsByProvider.get(entry.id)}
                      globallyEnabled={isProviderEnabledByPolicy(entry.id, globalStates)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {uncataloguedConfigured.length > 0 && (
        <p className="text-muted-foreground border-border border-t pt-4 text-xs">
          {uncataloguedConfigured.length} configured provider ID
          {uncataloguedConfigured.length === 1 ? ' is' : 's are'} no longer in the catalog:{' '}
          <span className="text-foreground font-mono">{uncataloguedConfigured.join(', ')}</span>
        </p>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <span className="bg-surface text-muted-foreground flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
          {icon}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-muted-foreground text-xs font-medium">{label}</span>
          <span className="text-foreground text-2xl font-semibold tabular-nums">{value}</span>
          <span className="text-muted-foreground truncate text-[11px]">{note}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function CategoryLink({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
        active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      {label} <span className="text-muted-foreground tabular-nums">{count}</span>
    </Link>
  );
}

function ProviderAdminCard({
  entry,
  stats,
  metrics,
  globallyEnabled,
}: {
  entry: CatalogEntry;
  stats: ProviderStats;
  metrics: ProviderMetrics | undefined;
  globallyEnabled: boolean;
}) {
  const implemented = isProviderImplemented(entry.category, entry.id);
  const successRate = stats.requests > 0 ? (stats.successes / stats.requests) * 100 : null;
  const liveLatency =
    metrics && metrics.totalRequests > 0 ? `${formatCount(metrics.averageLatencyMs)} ms` : '—';
  const circuit = metrics?.circuitState;

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-4 p-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h3 className="text-foreground text-sm font-semibold">{entry.name}</h3>
              {entry.recommended && <Badge variant="accent">Recommended</Badge>}
              {entry.free && <Badge variant="success">Free tier</Badge>}
              {!implemented && <Badge variant="outline">Catalog only</Badge>}
              {!globallyEnabled && <Badge variant="danger">Globally disabled</Badge>}
            </div>
            {!globallyEnabled ? (
              <Badge variant="danger">Unavailable</Badge>
            ) : circuit === 'open' ? (
              <Badge variant="danger">Circuit open</Badge>
            ) : circuit === 'half-open' ? (
              <Badge variant="warning">Recovering</Badge>
            ) : (
              configuredBadge(stats, implemented)
            )}
          </div>
          <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
            {entry.description}
          </p>
        </div>

        <dl className="border-border grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3">
          <Metric
            label="Configured"
            value={stats.configured > 0 ? `${stats.enabled}/${stats.configured}` : 'None'}
            note={
              stats.unhealthy > 0
                ? `${stats.unhealthy} unhealthy`
                : stats.configured > 0
                  ? 'enabled / total'
                  : 'No account has added it'
            }
          />
          <Metric
            label="Requests (30d)"
            value={stats.requests > 0 ? formatCount(stats.requests) : '—'}
            note={successRate === null ? 'No usage' : `${successRate.toFixed(1)}% successful`}
          />
          <Metric
            label="Live latency"
            value={liveLatency}
            note={
              metrics ? `${formatCount(metrics.totalRequests)} live requests` : 'No live traffic'
            }
          />
          <Metric
            label="Last used"
            value={stats.lastUsedAt ? formatDate(stats.lastUsedAt) : '—'}
            note={
              stats.tokens > 0 || stats.estimatedCost > 0
                ? `${formatCount(stats.tokens)} tokens · $${stats.estimatedCost.toFixed(2)}`
                : '30-day totals'
            }
          />
        </dl>

        {metrics?.lastError && (
          <p className="text-danger line-clamp-2 text-[11px]" title={metrics.lastError}>
            Last live error: {metrics.lastError}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          {entry.website && (
            <a
              href={entry.website}
              target="_blank"
              rel="noreferrer"
              className="text-accent inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Website
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
          {entry.apiKeyUrl && (
            <a
              href={entry.apiKeyUrl}
              target="_blank"
              rel="noreferrer"
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Setup docs
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
          <span className="text-muted-foreground ml-auto font-mono text-[10px]">{entry.id}</span>
        </div>

        <form action={setProviderGlobalEnabledAction} className="border-border border-t pt-3">
          <input type="hidden" name="providerId" value={entry.id} />
          <input type="hidden" name="enabled" value={globallyEnabled ? 'false' : 'true'} />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-foreground text-xs font-medium">Global availability</p>
              <p className="text-muted-foreground text-[10px]">
                {globallyEnabled
                  ? 'Available to every account that configures it.'
                  : 'Hidden from settings and blocked from use.'}
              </p>
            </div>
            <Button
              type="submit"
              variant={globallyEnabled ? 'outline' : 'primary'}
              size="sm"
              className="shrink-0"
            >
              <Power className="h-3.5 w-3.5" aria-hidden />
              {globallyEnabled ? 'Disable globally' : 'Enable globally'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
        {label}
      </dt>
      <dd className="text-foreground truncate text-sm font-medium tabular-nums">{value}</dd>
      <dd className="text-muted-foreground truncate text-[10px]">{note}</dd>
    </div>
  );
}

function configuredBadge(stats: ProviderStats, implemented: boolean) {
  if (stats.unhealthy > 0) return <Badge variant="warning">Unhealthy</Badge>;
  if (!implemented) return null;
  if (stats.configured === 0) return <Badge variant="outline">Not configured</Badge>;
  return <Badge variant="success">Configured</Badge>;
}
