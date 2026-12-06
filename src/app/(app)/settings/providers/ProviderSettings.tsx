'use client';

/**
 * ProviderSettings — Premium UI for managing provider configurations.
 *
 * Three tabs: AI, Shopping, Price.
 * Each tab shows configured providers as rich cards.
 * Adding a provider uses a modal dialog.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { GlassButton } from '@zakisheriff/liquid-glass';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Boxes,
  Check,
  ChevronDown,
  DollarSign,
  ExternalLink,
  Gift,
  Key,
  LayoutGrid,
  Loader2,
  Pencil,
  Plus,
  Power,
  Server,
  ShoppingCart,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import {
  describeAutoModel,
  getProviderModelExamples,
  isAutoModelProvider,
} from '@/lib/providers/models';
import { Badge } from '@/components/ui/Badge';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { Input } from '@/components/ui/Input';
import { Modal, useDisclosure } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { BraveSearchPanel } from './BraveSearchPanel';
import { ProviderBrandIcon } from './ProviderBrandIcon';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface ConfiguredProvider {
  id: string;
  providerId: string;
  name: string;
  category: string;
  enabled: boolean;
  globallyDisabled: boolean;
  priority: number;
  isDefault: boolean;
  lastStatus: string;
  lastError: string | null;
  lastHealthCheck: string | null;
  createdAt: string;
}

interface AvailableProvider {
  id: string;
  name: string;
  category: string;
  description: string;
  fields: { name: string; label: string; type: string; placeholder?: string; required?: boolean }[];
  website?: string;
  apiKeyUrl?: string;
  free?: boolean;
  freeTier?: string;
  recommended?: boolean;
  openSource?: boolean;
  local?: boolean;
  setupHint?: string;
}

// Provider list is passed from the server component (from the authoritative catalog)
// No hard-coded provider definitions here.

type TabId = 'AI' | 'SHOPPING_SEARCH' | 'PRICE';

type PickerTabId = 'all' | 'free' | 'open-source' | 'hosted';

/** A little longer than the server timeout (25s for AI) so diagnostics arrive first. */
const CLIENT_TEST_TIMEOUT_MS = 30_000;

interface TestResultState {
  success: boolean;
  message: string;
  latency?: number;
  status: 'HEALTHY' | 'UNHEALTHY' | 'UNKNOWN';
  logs?: string[];
}

/** Trust the server's stored status; fall back to the outcome of the request. */
function normalizeStatus(value: unknown, success: boolean): TestResultState['status'] {
  if (value === 'HEALTHY' || value === 'UNHEALTHY' || value === 'UNKNOWN') return value;
  return success ? 'HEALTHY' : 'UNKNOWN';
}

const TABS: { id: TabId; label: string; icon: typeof Bot; description: string }[] = [
  {
    id: 'AI',
    label: 'AI Models',
    icon: Bot,
    description: 'Language models for chat and product identification',
  },
  {
    id: 'SHOPPING_SEARCH',
    label: 'Shopping',
    icon: ShoppingCart,
    description: 'Product search and price comparison',
  },
  {
    id: 'PRICE',
    label: 'Price Tracking',
    icon: DollarSign,
    description: 'Price history and alerts',
  },
];

// Provider brand tint for visual treatment (the mark itself comes from
// PROVIDER_BRAND_ICONS).
const PROVIDER_BRAND: Record<string, { gradient: string }> = {
  openrouter: { gradient: 'from-violet-500/10 to-purple-500/10' },
  openai: { gradient: 'from-emerald-500/10 to-teal-500/10' },
  brave: { gradient: 'from-orange-500/10 to-rose-500/10' },
  serpapi: { gradient: 'from-blue-500/10 to-cyan-500/10' },
  keepa: { gradient: 'from-orange-500/10 to-amber-500/10' },
};

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

interface ProviderSettingsProps {
  providers: ConfiguredProvider[];
  availableProviders: AvailableProvider[];
}

export function ProviderSettings({
  providers: initialProviders,
  availableProviders,
}: ProviderSettingsProps) {
  const [activeTab, setActiveTab] = useState<TabId>('AI');
  const [pickerTab, setPickerTab] = useState<PickerTabId>('all');
  const [providers, setProviders] = useState(initialProviders);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResultState>>({});
  const [editingProvider, setEditingProvider] = useState<ConfiguredProvider | null>(null);
  const addModal = useDisclosure();
  const toast = useToast();

  const tabProviders = providers.filter((p) => p.category === activeTab);
  const tabAvailable = availableProviders.filter((p) => p.category === activeTab);
  const freeAvailable = tabAvailable.filter((p) => p.free);
  const openSourceAvailable = tabAvailable.filter((p) => p.openSource);
  const hostedAvailable = tabAvailable.filter((p) => !p.openSource);
  const activeTabMeta = TABS.find((t) => t.id === activeTab)!;

  const pickerTabs: { id: PickerTabId; label: string; icon: typeof Bot; count: number }[] = [
    { id: 'all', label: 'All providers', icon: LayoutGrid, count: tabAvailable.length },
  ];
  if (freeAvailable.length > 0) {
    pickerTabs.push({
      id: 'free',
      label: 'Free — no credits',
      icon: Gift,
      count: freeAvailable.length,
    });
  }
  if (openSourceAvailable.length > 0) {
    pickerTabs.push({
      id: 'open-source',
      label: 'Open source',
      icon: Server,
      count: openSourceAvailable.length,
    });
  }
  if (hostedAvailable.length > 0) {
    pickerTabs.push({
      id: 'hosted',
      label: 'Hosted & proprietary',
      icon: Boxes,
      count: hostedAvailable.length,
    });
  }
  const resolvedPickerTab: PickerTabId = pickerTabs.some((tab) => tab.id === pickerTab)
    ? pickerTab
    : 'all';
  const pickerProviders =
    resolvedPickerTab === 'free'
      ? freeAvailable
      : resolvedPickerTab === 'open-source'
        ? openSourceAvailable
        : resolvedPickerTab === 'hosted'
          ? hostedAvailable
          : tabAvailable;

  const pickerTabRefs = useRef<Record<PickerTabId, HTMLButtonElement | null>>({
    all: null,
    free: null,
    'open-source': null,
    hosted: null,
  });

  const handlePickerTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const currentIndex = pickerTabs.findIndex((tab) => tab.id === resolvedPickerTab);
    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % pickerTabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + pickerTabs.length) % pickerTabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = pickerTabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextTab = pickerTabs[nextIndex];
    setPickerTab(nextTab.id);
    pickerTabRefs.current[nextTab.id]?.focus();
  };

  // ─── Actions ───

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this provider? This cannot be undone.')) return;
    setIsDeleting(id);

    try {
      const res = await fetch(`/api/providers/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setProviders((prev) => prev.filter((p) => p.id !== id));
        toast.success('Provider removed successfully');
      } else {
        toast.error('Failed to remove provider');
      }
    } catch {
      toast.error('Failed to remove provider');
    } finally {
      setIsDeleting(null);
    }
  };

  const handleTest = async (id: string) => {
    setIsTesting(id);
    setTestResults((prev) => ({
      ...prev,
      [id]: { success: false, message: 'Testing…', status: 'UNKNOWN' },
    }));

    try {
      const res = await fetch(`/api/providers/${id}/test`, {
        method: 'POST',
        signal: AbortSignal.timeout(CLIENT_TEST_TIMEOUT_MS),
      });
      const data = await res.json().catch(() => null);
      const logs = Array.isArray(data?.logs)
        ? data.logs.filter((line: unknown): line is string => typeof line === 'string')
        : [];
      const result: TestResultState = {
        success: Boolean(data?.success),
        message: data?.message || (data?.success ? 'Connection healthy' : 'Connection failed'),
        latency: typeof data?.latency === 'number' ? data.latency : undefined,
        status: normalizeStatus(data?.status, Boolean(data?.success)),
        logs,
      };
      setTestResults((prev) => ({ ...prev, [id]: result }));
      // Reflect the test outcome on the card immediately (the badge and the
      // "skipped" note otherwise keep showing the status from page load).
      setProviders((prev) =>
        prev.map((provider) =>
          provider.id === id
            ? {
                ...provider,
                lastStatus: result.status,
                lastError: result.success ? null : result.message,
                lastHealthCheck: new Date().toISOString(),
              }
            : provider
        )
      );
      if (result.success) {
        toast.success(`${providers.find((p) => p.id === id)?.name}: Connection verified`);
      } else {
        toast.error(`${providers.find((p) => p.id === id)?.name}: ${result.message}`);
      }
    } catch (error) {
      const timedOut =
        error instanceof DOMException &&
        (error.name === 'TimeoutError' || error.name === 'AbortError');
      const result: TestResultState = {
        success: false,
        message: timedOut
          ? 'No reply within 12 seconds — the test was cancelled.'
          : 'Test failed before the provider replied.',
        status: 'UNKNOWN',
        logs: [
          timedOut
            ? 'Client timeout after 12 seconds. The server did not return test diagnostics.'
            : `Client request error: ${error instanceof Error ? error.name : 'Unknown error'}`,
        ],
      };
      setTestResults((prev) => ({ ...prev, [id]: result }));
      toast.error(`${providers.find((p) => p.id === id)?.name}: ${result.message}`);
    } finally {
      setIsTesting(null);
    }
  };

  const handleAdd = useCallback(
    async (providerId: string, config: Record<string, string>) => {
      const providerDef = availableProviders.find((p) => p.id === providerId);
      if (!providerDef) return;

      const res = await fetch('/api/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId,
          category: providerDef.category,
          name: providerDef.name,
          config,
        }),
      });

      const data = await res.json();
      if (data.success && data.provider) {
        setProviders((prev) => [
          ...prev.map((provider) =>
            providerDef.category === 'SHOPPING_SEARCH' && providerId === 'brave'
              ? { ...provider, isDefault: false }
              : provider
          ),
          { ...data.provider, globallyDisabled: false },
        ]);
        addModal.onClose();
        toast.success(`${providerDef.name} connected successfully`);
      } else {
        throw new Error(data.error || 'Failed to add provider');
      }
    },
    [addModal, toast, availableProviders]
  );

  // ─── Render ───

  return (
    <div className="space-y-8">
      {/* Tab Navigation */}
      <div
        role="tablist"
        aria-label="Provider categories"
        className="border-border bg-surface/50 inline-flex max-w-full flex-wrap gap-1 rounded-lg border p-1"
      >
        {TABS.map((tab) => {
          const count = providers.filter((p) => p.category === tab.id).length;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              role="tab"
              aria-selected={isActive}
              className={cn(
                'group relative flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-all duration-200',
                isActive
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <tab.icon className={cn('h-4 w-4', isActive && 'text-accent')} />
              {tab.label}
              {count > 0 && (
                <span
                  className={cn(
                    'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold',
                    isActive ? 'bg-accent/10 text-accent' : 'bg-surface text-muted-foreground'
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{activeTabMeta.label}</h2>
          <p className="text-muted-foreground text-sm">{activeTabMeta.description}</p>
        </div>
        <GlassButton
          onClick={() => {
            setPickerTab('all');
            addModal.onOpen();
          }}
          variant="filled"
          tint="var(--accent)"
          icon={<Plus className="h-4 w-4" />}
        >
          Add Provider
        </GlassButton>
      </div>

      {/* Provider Cards Grid */}
      {tabProviders.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {tabProviders.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              testResult={testResults[provider.id]}
              isTesting={isTesting === provider.id}
              isDeleting={isDeleting === provider.id}
              onTest={() => handleTest(provider.id)}
              onDelete={() => handleDelete(provider.id)}
              onEdit={
                provider.providerId === 'brave' ? () => setEditingProvider(provider) : undefined
              }
            />
          ))}
        </div>
      ) : (
        <EmptyState tab={activeTabMeta} onAdd={addModal.onOpen} />
      )}

      {activeTab === 'SHOPPING_SEARCH' && tabProviders.some((p) => p.providerId === 'brave') && (
        <BraveSearchPanel />
      )}

      {/* Add Provider Modal */}
      <Modal
        open={addModal.open}
        onClose={addModal.onClose}
        title={`Add ${activeTabMeta.label} Provider`}
        description="Choose a provider and enter its connection details to get started."
        size="2xl"
        toolbar={
          <div
            role="tablist"
            aria-label="Provider type"
            aria-orientation="horizontal"
            className="border-border bg-surface/50 flex flex-wrap gap-1 rounded-lg border p-1"
          >
            {pickerTabs.map((tab) => {
              const isActive = resolvedPickerTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    pickerTabRefs.current[tab.id] = node;
                  }}
                  type="button"
                  id={`provider-picker-tab-${tab.id}`}
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`provider-picker-panel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setPickerTab(tab.id)}
                  onKeyDown={handlePickerTabKeyDown}
                  className={cn(
                    'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <tab.icon className={cn('h-3.5 w-3.5', isActive && 'text-accent')} />
                  {tab.label}
                  <span
                    className={cn(
                      'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold',
                      isActive ? 'bg-accent/10 text-accent' : 'bg-surface text-muted-foreground'
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        }
      >
        {pickerTabs.map((tab) => {
          const isActive = resolvedPickerTab === tab.id;

          return (
            <div
              key={tab.id}
              role="tabpanel"
              id={`provider-picker-panel-${tab.id}`}
              aria-labelledby={`provider-picker-tab-${tab.id}`}
              tabIndex={0}
              hidden={!isActive}
              className="focus-visible:ring-ring space-y-5 rounded-lg focus-visible:ring-2 focus-visible:outline-none"
            >
              {isActive && (
                <>
                  {tab.id === 'open-source' && (
                    <p className="text-muted-foreground bg-surface/60 rounded-md px-3 py-2.5 text-xs leading-relaxed">
                      Run these on your own hardware. “Localhost” means the machine running DerList,
                      not the browser. These are independent open-source projects; DerList provides
                      the OpenAI-compatible connector.
                    </p>
                  )}

                  {tab.id === 'free' && (
                    <p className="text-muted-foreground bg-surface/60 rounded-md px-3 py-2.5 text-xs leading-relaxed">
                      These providers work without buying credits or starting a trial. Free tiers
                      can be rate limited, and the provider may train on free-tier requests.
                    </p>
                  )}

                  {pickerProviders.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {pickerProviders.map((available) => (
                        <AddProviderCard
                          key={available.id}
                          provider={available}
                          isConfigured={providers.some((p) => p.providerId === available.id)}
                          onAdd={handleAdd}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted-foreground py-10 text-center text-sm">
                      No providers in this group.
                    </p>
                  )}
                </>
              )}
            </div>
          );
        })}
      </Modal>

      <BraveEditModal
        key={editingProvider?.id ?? 'closed'}
        provider={editingProvider}
        onClose={() => setEditingProvider(null)}
        onSaved={() => {
          const savedId = editingProvider?.id;
          setEditingProvider(null);
          if (savedId) {
            setProviders((prev) =>
              prev.map((provider) =>
                provider.id === savedId
                  ? { ...provider, lastStatus: 'UNKNOWN', lastError: null, lastHealthCheck: null }
                  : provider
              )
            );
            setTestResults((prev) => {
              const next = { ...prev };
              delete next[savedId];
              return next;
            });
          }
          toast.success('Brave Search keys updated');
        }}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Provider Card
// ─────────────────────────────────────────────────────────────────────────────

function ProviderCard({
  provider,
  testResult,
  isTesting,
  isDeleting,
  onTest,
  onDelete,
  onEdit,
}: {
  provider: ConfiguredProvider;
  testResult?: TestResultState;
  isTesting: boolean;
  isDeleting: boolean;
  onTest: () => void;
  onDelete: () => void;
  onEdit?: () => void;
}) {
  const brand = PROVIDER_BRAND[provider.providerId] || {
    gradient: 'from-gray-500/10 to-gray-400/10',
  };

  const statusLabel = provider.globallyDisabled
    ? 'Unavailable'
    : provider.lastStatus === 'HEALTHY'
      ? 'Healthy'
      : provider.lastStatus === 'UNHEALTHY'
        ? 'Unhealthy'
        : 'Unknown';

  const statusVariant = provider.globallyDisabled
    ? ('danger' as const)
    : provider.lastStatus === 'HEALTHY'
      ? 'success'
      : provider.lastStatus === 'UNHEALTHY'
        ? 'danger'
        : ('secondary' as const);

  return (
    <GlassPanel
      radius="16px"
      className="group relative flex h-full flex-col transition-shadow duration-200 hover:shadow-md"
    >
      {/* Gradient accent bar */}
      <div
        className={cn(
          'absolute inset-x-0 top-0 h-1 rounded-t-[16px] bg-gradient-to-r',
          brand.gradient
        )}
      />

      <div className="flex flex-1 flex-col p-5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-md bg-gradient-to-br',
                brand.gradient
              )}
            >
              <ProviderBrandIcon providerId={provider.providerId} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate leading-tight font-semibold" title={provider.name}>
                {provider.name}
              </h3>
              <p className="text-muted-foreground truncate text-xs">{provider.providerId}</p>
            </div>
            {provider.providerId === 'brave' && (
              <Badge variant="accent" className="shrink-0 gap-1 text-[10px]">
                <Sparkles className="h-3 w-3" />
                Recommended
              </Badge>
            )}
          </div>

          {/* Status badge */}
          <Badge variant={statusVariant} className="shrink-0 text-xs">
            {statusLabel}
          </Badge>
        </div>

        {/* Meta row */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {provider.isDefault && (
            <Badge variant="accent" className="gap-1 text-xs">
              <Zap className="h-3 w-3" />
              Default
            </Badge>
          )}
          <Badge variant="outline" className="gap-1 text-xs">
            Priority {provider.priority}
          </Badge>
          {provider.globallyDisabled ? (
            <Badge variant="danger" className="gap-1 text-xs">
              <AlertCircle className="h-3 w-3" />
              Disabled by admin
            </Badge>
          ) : provider.enabled ? (
            <Badge variant="success" className="gap-1 text-xs">
              <Check className="h-3 w-3" />
              Active
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-xs">
              Disabled
            </Badge>
          )}
        </div>

        {provider.lastStatus === 'UNHEALTHY' && (
          <p
            className="text-danger/90 mt-2 line-clamp-2 text-xs"
            title={provider.lastError ?? undefined}
          >
            Skipped for all requests until its next test passes
            {provider.lastError ? ` — ${provider.lastError}` : '.'}
          </p>
        )}

        {/* Test result and diagnostics */}
        {testResult && (
          <div
            className={cn(
              'mt-3 rounded-lg px-3 py-2 text-xs font-medium',
              testResult.success ? 'bg-success/5 text-success' : 'bg-danger/5 text-danger'
            )}
          >
            <div className="flex items-center gap-2">
              {testResult.success ? (
                <Check className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="min-w-0 flex-1">{testResult.message}</span>
              {typeof testResult.latency === 'number' && (
                <span className="shrink-0 opacity-70">{testResult.latency} ms</span>
              )}
            </div>

            {testResult.logs && testResult.logs.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-[11px] font-semibold opacity-80 hover:opacity-100">
                  Diagnostics
                </summary>
                <pre className="bg-background/60 border-border mt-2 max-h-56 overflow-auto rounded-md border p-2 text-[11px] leading-relaxed font-normal break-words whitespace-pre-wrap">
                  {testResult.logs.join('\n')}
                </pre>
              </details>
            )}
          </div>
        )}

        {/* Actions pinned to the bottom so buttons line up across the grid */}
        <div className="flex-1" />
        <div className="border-border mt-4 flex items-center gap-2 border-t pt-4">
          {onEdit && (
            <GlassButton
              variant="clear"
              size="sm"
              onClick={onEdit}
              disabled={provider.globallyDisabled}
              icon={<Pencil className="h-3.5 w-3.5" />}
            >
              Edit
            </GlassButton>
          )}
          <GlassButton
            variant="clear"
            size="sm"
            onClick={onTest}
            disabled={isTesting || provider.globallyDisabled}
            title={
              provider.globallyDisabled
                ? 'An administrator disabled this provider for the whole instance.'
                : undefined
            }
            icon={
              isTesting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Power className="h-3.5 w-3.5" />
              )
            }
          >
            Test
          </GlassButton>
          <div className="flex-1" />
          <GlassButton
            variant="clear"
            destructive
            size="sm"
            onClick={onDelete}
            disabled={isDeleting}
            icon={
              isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )
            }
          >
            Remove
          </GlassButton>
        </div>
      </div>
    </GlassPanel>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Brave Edit Modal
// ─────────────────────────────────────────────────────────────────────────────

function BraveEditModal({
  provider,
  onClose,
  onSaved,
}: {
  provider: ConfiguredProvider | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [apiKey, setApiKey] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [hasAdminKey, setHasAdminKey] = useState(false);
  const [clearAdminKey, setClearAdminKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const providerId = provider?.id;

  useEffect(() => {
    if (!providerId) return;
    let active = true;

    fetch(`/api/providers/${providerId}`, { headers: { Accept: 'application/json' } })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.provider) {
          throw new Error(data?.error || 'Could not load the saved key status.');
        }
        if (!active) return;
        setHasApiKey(Boolean(data.provider.hasApiKey));
        setHasAdminKey(Boolean(data.provider.hasAdminKey));
      })
      .catch(() => {
        if (active) {
          setError('Could not load the saved key status. You can still enter a new key.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [providerId]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!provider) return;

    const nextApiKey = apiKey.trim();
    const nextAdminKey = adminKey.trim();
    if (!nextApiKey && !nextAdminKey && !clearAdminKey) {
      setError('Enter a Search or Admin API key, or choose to remove the saved Admin key.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const config: Record<string, string> = {};
      if (nextApiKey) config.apiKey = nextApiKey;
      if (nextAdminKey) config.adminKey = nextAdminKey;

      const response = await fetch(`/api/providers/${provider.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config,
          ...(clearAdminKey && !nextAdminKey ? { clearAdminKey: true } : {}),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to update Brave Search keys.');
      }

      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Brave Search keys.');
    } finally {
      setSaving(false);
    }
  };

  if (!provider) return null;

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit Brave Search"
      description="Update either key without disconnecting the provider. Saved keys are never shown."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="border-border bg-surface/50 space-y-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Search API key</p>
              <p className="text-muted-foreground text-xs">
                Used for web, images, news, answers, and SearchOS fallback.
              </p>
            </div>
            <Badge variant={hasApiKey ? 'success' : 'secondary'} className="gap-1 text-xs">
              {loading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : hasApiKey ? (
                <Check className="h-3 w-3" />
              ) : null}
              {loading ? 'Checking' : hasApiKey ? 'Saved' : 'Not set'}
            </Badge>
          </div>
          <Input
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            aria-label="Search API key"
            placeholder={hasApiKey ? 'Leave blank to keep the saved key' : 'BSA...'}
            autoComplete="new-password"
            spellCheck={false}
            className="font-mono text-sm"
          />
          <p className="text-muted-foreground text-[11px]">
            Leave blank to keep the current Search API key. Editing the Admin key never changes it.
          </p>
        </div>

        <div className="border-border bg-surface/50 space-y-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Admin API key</p>
              <p className="text-muted-foreground text-xs">
                Optional. Enables usage reporting in the Brave API console.
              </p>
            </div>
            <Badge variant={hasAdminKey ? 'success' : 'secondary'} className="gap-1 text-xs">
              {hasAdminKey && <Check className="h-3 w-3" />}
              {hasAdminKey ? 'Saved' : 'Optional'}
            </Badge>
          </div>
          <Input
            type="password"
            value={adminKey}
            aria-label="Admin API key"
            onChange={(event) => {
              setAdminKey(event.target.value);
              if (event.target.value.trim()) setClearAdminKey(false);
            }}
            placeholder={hasAdminKey ? 'Leave blank to keep the saved admin key' : 'bsk_admin_...'}
            autoComplete="new-password"
            spellCheck={false}
            className="font-mono text-sm"
          />
          {hasAdminKey && (
            <label className="flex cursor-pointer items-start gap-2 text-xs">
              <input
                type="checkbox"
                checked={clearAdminKey}
                onChange={(event) => {
                  setClearAdminKey(event.target.checked);
                  if (event.target.checked) setAdminKey('');
                }}
                className="mt-0.5 h-3.5 w-3.5"
              />
              <span>
                Remove the saved Admin key
                <span className="text-muted-foreground block">
                  Usage reporting will stop; the Search API key and all search endpoints stay
                  active.
                </span>
              </span>
            </label>
          )}
        </div>

        {error && (
          <div className="bg-danger/5 text-danger flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <GlassButton
            type="submit"
            variant="filled"
            tint="var(--accent)"
            disabled={saving}
            icon={
              saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />
            }
          >
            Save changes
          </GlassButton>
          <GlassButton type="button" variant="clear" onClick={onClose} disabled={saving}>
            Cancel
          </GlassButton>
        </div>
      </form>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Empty State
// ─────────────────────────────────────────────────────────────────────────────

function EmptyState({
  tab,
  onAdd,
}: {
  tab: { id: TabId; label: string; icon: typeof Bot; description: string };
  onAdd: () => void;
}) {
  const TabIcon = tab.icon;
  return (
    <GlassPanel radius="16px" className="border-border border border-dashed">
      <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="bg-surface flex h-14 w-14 items-center justify-center rounded-lg">
          <TabIcon className="text-muted-foreground h-6 w-6" />
        </div>
        <h3 className="mt-4 font-semibold">No {tab.label.toLowerCase()} providers</h3>
        <p className="text-muted-foreground mt-1.5 max-w-sm text-sm">
          {tab.description}. Add a provider to unlock these features.
        </p>
        <GlassButton
          onClick={onAdd}
          variant="filled"
          tint="var(--accent)"
          className="mt-6"
          icon={<Plus className="h-4 w-4" />}
        >
          Add {tab.label} Provider
        </GlassButton>
      </div>
    </GlassPanel>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Add Provider Card (inside modal)
// ─────────────────────────────────────────────────────────────────────────────

function AddProviderCard({
  provider,
  isConfigured,
  onAdd,
}: {
  provider: AvailableProvider;
  isConfigured: boolean;
  onAdd: (providerId: string, config: Record<string, string>) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const brand = PROVIDER_BRAND[provider.id] || {
    gradient: 'from-gray-500/10 to-gray-400/10',
  };
  const primaryUrl = provider.apiKeyUrl ?? provider.website;
  const hasKeyLink = Boolean(provider.apiKeyUrl);
  const isSetupGuide = Boolean(provider.openSource || provider.local);
  const primaryLabel = hasKeyLink
    ? isSetupGuide
      ? 'Setup guide'
      : 'Get API key'
    : 'Provider website';
  const showWebsite = Boolean(provider.website && provider.website !== primaryUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate required fields
    const requiredFields = provider.fields.filter((f) => f.required !== false);
    for (const field of requiredFields) {
      if (!config[field.name]?.trim()) {
        setError(`${field.label} is required.`);
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);

    try {
      // `_modelMode` and `_manualModel` are form-local; only real configuration
      // belongs in the stored provider credentials.
      const payload = Object.fromEntries(
        Object.entries(config).filter(([key]) => !key.startsWith('_'))
      );
      await onAdd(provider.id, payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add provider.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={cn(
        'border-border h-full rounded-md border transition-all duration-200',
        expanded ? 'bg-card ring-accent/10 col-span-full shadow-sm ring-1' : 'hover:bg-card/50',
        isConfigured && 'opacity-60'
      )}
    >
      {/* Provider header (clickable) */}
      <button
        type="button"
        onClick={() => !isConfigured && setExpanded(!expanded)}
        disabled={isConfigured}
        className="flex w-full items-center gap-4 p-4 text-left"
      >
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-gradient-to-br',
            brand.gradient
          )}
        >
          <ProviderBrandIcon providerId={provider.id} className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-semibold">{provider.name}</h4>
            {provider.recommended && (
              <Badge variant="accent" className="gap-1 text-[10px] tracking-wide uppercase">
                <Sparkles className="h-3 w-3" />
                Recommended
              </Badge>
            )}
            {provider.free && (
              <Badge
                variant="success"
                className="gap-1 text-[10px] tracking-wide uppercase"
                title={provider.freeTier}
              >
                <Gift className="h-3 w-3" />
                Free
              </Badge>
            )}
            {provider.openSource && (
              <Badge variant="secondary" className="gap-1 text-[10px] tracking-wide uppercase">
                <Sparkles className="h-3 w-3" />
                Open source
              </Badge>
            )}
            {isConfigured && (
              <Badge variant="success" className="gap-1 text-xs">
                <Check className="h-3 w-3" />
                Connected
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm">
            {provider.description}
          </p>
          {provider.free && provider.freeTier && (
            <p className="text-success/90 mt-1 truncate text-[11px] font-medium">
              {provider.freeTier}
            </p>
          )}
        </div>

        {!isConfigured && (
          <ChevronDown
            aria-hidden
            className={cn(
              'text-muted-foreground h-4 w-4 shrink-0 transition-transform',
              expanded && 'rotate-180'
            )}
          />
        )}
      </button>

      {primaryUrl && (
        <div className="border-border flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-4 py-2.5">
          <a
            href={primaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
          >
            {hasKeyLink && !isSetupGuide ? (
              <Key className="h-3 w-3" aria-hidden />
            ) : (
              <BookOpen className="h-3 w-3" aria-hidden />
            )}
            {primaryLabel}
            <ExternalLink className="h-3 w-3 opacity-70" aria-hidden />
          </a>
          {showWebsite && provider.website && (
            <a
              href={provider.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground text-xs transition-colors"
            >
              Website
            </a>
          )}
        </div>
      )}

      {/* Expanded form */}
      {expanded && (
        <form onSubmit={handleSubmit} className="border-border border-t px-4 pt-4 pb-4">
          {error && (
            <div className="bg-danger/5 text-danger mb-4 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {provider.setupHint && (
            <div className="bg-surface/60 text-muted-foreground mb-4 rounded-md px-3 py-2.5 text-xs leading-relaxed">
              <p className="text-foreground mb-1 font-medium">Setup</p>
              {provider.setupHint}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {provider.fields.map((field) => {
              // Special model selector for AI providers
              if (field.name === 'model' && isAutoModelProvider(provider.id)) {
                const modelMode = config._modelMode ?? (config[field.name] ? 'manual' : 'auto');
                const manualModel = config._manualModel ?? config[field.name] ?? '';
                const autoSummary = describeAutoModel(provider.id);
                const isAuto = modelMode === 'auto';
                const examples = getProviderModelExamples(provider.id);

                const setMode = (mode: string) => {
                  setConfig((prev) => ({
                    ...prev,
                    _modelMode: mode,
                    _manualModel: prev._manualModel ?? prev.model ?? '',
                    model: mode === 'auto' ? '' : (prev._manualModel ?? prev.model ?? ''),
                  }));
                };

                const setManualModel = (value: string) => {
                  setConfig((prev) => ({ ...prev, _manualModel: value, model: value }));
                };

                return (
                  <div key={field.name} className="space-y-3 sm:col-span-2">
                    <p className="text-sm font-medium">AI Model</p>
                    <div className="space-y-2">
                      <label
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors',
                          isAuto ? 'border-accent bg-accent/5' : 'border-border hover:bg-surface/50'
                        )}
                      >
                        <input
                          type="radio"
                          name={`model-mode-${provider.id}`}
                          checked={isAuto}
                          onChange={() => setMode('auto')}
                          className="h-4 w-4"
                        />
                        <div className="flex-1">
                          <span className="text-sm font-medium">Automatic (Recommended)</span>
                          <p className="text-muted-foreground mt-0.5 text-xs">
                            DerList selects the best model for each task automatically.
                          </p>
                          <p className="text-accent mt-1 text-xs">{autoSummary}</p>
                        </div>
                      </label>
                      <div
                        className={cn(
                          'flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors',
                          !isAuto
                            ? 'border-accent bg-accent/5'
                            : 'border-border hover:bg-surface/50'
                        )}
                      >
                        <input
                          id={`model-mode-manual-${provider.id}`}
                          type="radio"
                          name={`model-mode-${provider.id}`}
                          checked={!isAuto}
                          onChange={() => setMode('manual')}
                          className="mt-0.5 h-4 w-4"
                        />
                        <div className="flex-1 space-y-2">
                          <label
                            htmlFor={`model-mode-manual-${provider.id}`}
                            className="block w-fit cursor-pointer text-sm font-medium"
                          >
                            Manual
                          </label>
                          <Input
                            type="text"
                            aria-label={`Manual AI model for ${provider.name}`}
                            aria-describedby={`manual-model-help-${provider.id}`}
                            value={manualModel}
                            onChange={(e) => setManualModel(e.target.value)}
                            placeholder={examples[0]}
                            className={cn(
                              'font-mono text-sm',
                              isAuto && 'cursor-not-allowed opacity-50'
                            )}
                            disabled={isAuto}
                          />
                          <p
                            id={`manual-model-help-${provider.id}`}
                            className="text-muted-foreground text-[11px]"
                          >
                            Examples: {examples.join(', ')}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={field.name} className="space-y-2">
                  <label
                    htmlFor={`provider-field-${provider.id}-${field.name}`}
                    className="flex items-center gap-2 text-sm font-medium"
                  >
                    <Key className="text-muted-foreground h-3.5 w-3.5" />
                    {field.label}
                  </label>
                  <Input
                    id={`provider-field-${provider.id}-${field.name}`}
                    type={field.type === 'password' ? 'password' : 'text'}
                    value={config[field.name] ?? ''}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                    className="font-mono text-sm"
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex items-center gap-3">
            <GlassButton
              type="submit"
              variant="filled"
              tint="var(--accent)"
              disabled={isSubmitting}
              icon={
                isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )
              }
            >
              Connect {provider.name}
            </GlassButton>
            <GlassButton
              type="button"
              variant="clear"
              onClick={() => {
                setExpanded(false);
                setError(null);
              }}
            >
              Cancel
            </GlassButton>
          </div>
        </form>
      )}
    </div>
  );
}
