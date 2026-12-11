'use client';

/**
 * Crawl4AIStatus — the instance-wide crawler provider.
 *
 * The crawler is deployment infrastructure (one per instance), so the owner
 * picks between a self-hosted Crawl4AI server and Crawl4AI Cloud. The choice
 * and the API key are stored server-side; the key is never sent to the browser.
 * Everyone else sees read-only status. Health runs on mount and on Test.
 */
import { useCallback, useEffect, useState } from 'react';
import { GlassButton } from '@zakisheriff/liquid-glass';
import { AlertCircle, Check, Cloud, Globe, Loader2, Power, Save, Server } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/Badge';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

type Crawl4AIMode = 'self-hosted' | 'cloud' | null;
type CrawlerProvider = 'self-hosted' | 'cloud';

type CheckState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'done'; reachable: boolean; latencyMs: number; message: string };

const CLIENT_TIMEOUT_MS = 12_000;

function normalizeServerUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

/** Keep in sync with src/lib/products/crawl4ai-settings.ts (server module). */
const DEFAULT_SELF_HOSTED_URL = 'http://127.0.0.1:11235';
const CLOUD_URL = 'https://api.crawl4ai.com';

const MODE_LABELS: Record<Exclude<Crawl4AIMode, null>, string> = {
  'self-hosted': 'Self-hosted',
  cloud: 'Crawl4AI Cloud',
};

interface Crawl4AIStatusProps {
  configured: boolean;
  mode: Crawl4AIMode;
  canManage: boolean;
  provider: CrawlerProvider;
  selfHostedUrl: string;
  hasSelfHostedApiKey: boolean;
  hasCloudApiKey: boolean;
}

export function Crawl4AIStatus({
  configured,
  mode,
  canManage,
  provider,
  selfHostedUrl,
  hasSelfHostedApiKey,
  hasCloudApiKey,
}: Crawl4AIStatusProps) {
  const [check, setCheck] = useState<CheckState>(() =>
    configured ? { status: 'checking' } : { status: 'idle' }
  );
  const [selected, setSelected] = useState<CrawlerProvider>(provider);
  // The provider the instance is actually using; differs from `selected`
  // until the owner saves the change.
  const [savedProvider, setSavedProvider] = useState<CrawlerProvider>(provider);
  const [serverUrl, setServerUrl] = useState(selfHostedUrl || DEFAULT_SELF_HOSTED_URL);
  const [savedServerUrl, setSavedServerUrl] = useState(selfHostedUrl);
  const [apiKey, setApiKey] = useState('');
  const [savedKeys, setSavedKeys] = useState({
    'self-hosted': hasSelfHostedApiKey,
    cloud: hasCloudApiKey,
  });
  const keySaved = savedKeys[selected];
  const urlChanged =
    selected === 'self-hosted' &&
    Boolean(normalizeServerUrl(savedServerUrl)) &&
    normalizeServerUrl(serverUrl) !== normalizeServerUrl(savedServerUrl);
  const [configuredNow, setConfiguredNow] = useState(configured);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const runCheck = useCallback(async () => {
    if (!configuredNow) return;

    try {
      const response = await fetch('/api/settings/crawl4ai/test', {
        method: 'POST',
        signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data) {
        setCheck({
          status: 'done',
          reachable: false,
          latencyMs: 0,
          message:
            typeof data?.error === 'string' ? data.error : 'The crawler check could not run.',
        });
        return;
      }

      setCheck({
        status: 'done',
        reachable: data.reachable === true,
        latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
        message: typeof data.message === 'string' ? data.message : 'The crawler check finished.',
      });
    } catch {
      setCheck({
        status: 'done',
        reachable: false,
        latencyMs: 0,
        message: 'The crawler check did not complete.',
      });
    }
  }, [configuredNow]);

  useEffect(() => {
    if (!configuredNow) return;
    // Defer the probe so the settings page can paint first.
    const timer = setTimeout(() => void runCheck(), 0);
    return () => clearTimeout(timer);
  }, [configuredNow, runCheck]);

  const handleTest = () => {
    setCheck({ status: 'checking' });
    void runCheck();
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const response = await fetch('/api/settings/crawl4ai', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selected,
          selfHostedUrl: selected === 'self-hosted' ? serverUrl : null,
          apiKey: apiKey || null,
        }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        toast.error(
          typeof data?.error === 'string' ? data.error : 'The crawler provider was not saved.'
        );
        setSaving(false);
        return;
      }

      setSavedKeys({
        'self-hosted': data.hasSelfHostedApiKey === true,
        cloud: data.hasCloudApiKey === true,
      });
      setSavedServerUrl(serverUrl);
      setApiKey('');
      setSavedProvider(selected);
      setConfiguredNow(true);
      setCheck({ status: 'checking' });
      toast.success(
        selected === 'cloud' ? 'Crawl4AI Cloud selected' : 'Self-hosted crawler selected'
      );
      // The server now resolves the saved setting, so this checks the new one.
      void runCheck();
    } catch {
      toast.error('Network error while saving the crawler provider.');
    } finally {
      setSaving(false);
    }
  };

  const badge = !configuredNow
    ? { variant: 'secondary' as const, label: 'Not configured' }
    : check.status === 'checking'
      ? { variant: 'secondary' as const, label: 'Checking' }
      : check.status === 'done'
        ? check.reachable
          ? { variant: 'success' as const, label: 'Reachable' }
          : { variant: 'danger' as const, label: 'Unreachable' }
        : { variant: 'secondary' as const, label: 'Not checked' };

  const modeLabel = MODE_LABELS[configuredNow ? savedProvider : (mode ?? savedProvider)];

  return (
    <GlassPanel padding="20px" radius="16px" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="bg-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-md">
            <Globe className="text-muted-foreground h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Crawl4AI</h2>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </div>
            <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
              Preferred crawler for imports, identification and price sync. Every account uses the
              instance crawler automatically; no per-user API key is needed. It is self-hosted by
              default, and the instance owner can switch to Crawl4AI Cloud.
            </p>
          </div>
        </div>

        <GlassButton
          variant="clear"
          size="sm"
          onClick={handleTest}
          disabled={!configuredNow || check.status === 'checking' || selected !== savedProvider}
          title={
            selected !== savedProvider ? 'Save this crawler choice before testing it.' : undefined
          }
          icon={
            check.status === 'checking' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Power className="h-3.5 w-3.5" />
            )
          }
        >
          Test
        </GlassButton>
      </div>

      {/* Provider choice */}
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            {
              id: 'self-hosted' as const,
              icon: Server,
              title: 'Self-hosted',
              description:
                'The shared crawler DerList hosts for every account. This is the default.',
            },
            {
              id: 'cloud' as const,
              icon: Cloud,
              title: 'Crawl4AI Cloud',
              description: 'Hosted crawling at api.crawl4ai.com with an instance Cloud API key.',
            },
          ] as const
        ).map((option) => {
          const active = selected === option.id;
          return (
            <button
              key={option.id}
              type="button"
              disabled={!canManage}
              onClick={() => {
                if (option.id === selected) return;
                setSelected(option.id);
                // The previous health result belongs to the other provider.
                setCheck({ status: 'idle' });
              }}
              aria-pressed={active}
              className={cn(
                'flex items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors',
                active ? 'border-accent bg-accent/5' : 'border-border hover:bg-surface/50',
                !canManage && 'cursor-default opacity-80'
              )}
            >
              <option.icon
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  active ? 'text-accent-text' : 'text-muted-foreground'
                )}
                aria-hidden
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{option.title}</span>
                <span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed">
                  {option.description}
                </span>
              </span>
              {active && (
                <Check className="text-accent-text ml-auto h-4 w-4 shrink-0" aria-hidden />
              )}
            </button>
          );
        })}
      </div>

      {/* Connection details */}
      {canManage ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {selected === 'self-hosted' ? (
            <div className="space-y-1.5">
              <label htmlFor="crawl4ai-url" className="text-sm font-medium">
                Server URL
              </label>
              <Input
                id="crawl4ai-url"
                value={serverUrl}
                onChange={(event) => setServerUrl(event.target.value)}
                placeholder={DEFAULT_SELF_HOSTED_URL}
                className="font-mono text-sm"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <span className="text-sm font-medium">Cloud endpoint</span>
              <p className="text-muted-foreground border-border bg-surface/40 rounded-md border px-3 py-2 font-mono text-sm">
                {CLOUD_URL}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="crawl4ai-key" className="text-sm font-medium">
              {selected === 'cloud' ? 'Cloud API key' : 'API token'}
              <span className="text-muted-foreground ml-1 text-xs font-normal">
                {selected === 'cloud' ? '(required)' : '(optional for local)'}
              </span>
            </label>
            <Input
              id="crawl4ai-key"
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={
                selected === 'cloud'
                  ? keySaved
                    ? 'Saved — leave blank to keep it'
                    : 'Paste the key'
                  : urlChanged
                    ? 'Paste the token for this server'
                    : keySaved
                      ? 'Saved — leave blank to keep it'
                      : 'Paste the key'
              }
              className="font-mono text-sm"
              autoComplete="off"
            />
          </div>
        </div>
      ) : (
        <p className="text-muted-foreground text-xs">
          Only the instance owner can change the crawler provider.
        </p>
      )}

      {canManage && (
        <div className="flex flex-wrap items-center gap-3">
          <GlassButton
            variant="filled"
            tint="var(--accent)"
            size="sm"
            onClick={() => void handleSave()}
            disabled={saving}
            icon={
              saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )
            }
          >
            Save crawler
          </GlassButton>
          <p className="text-muted-foreground text-xs">
            Saved to this instance — no restart needed. Test verifies the connection.
          </p>
        </div>
      )}

      <div className="border-border flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Mode</span>
          <span className="font-medium">{configuredNow ? modeLabel : '—'}</span>
        </div>
        {check.status === 'done' && check.latencyMs > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Latency</span>
            <span className="font-medium">{check.latencyMs} ms</span>
          </div>
        )}
      </div>

      <div aria-live="polite">
        {check.status === 'done' && (
          <div
            className={cn(
              'flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium',
              check.reachable ? 'bg-success/5 text-success' : 'bg-danger/5 text-danger'
            )}
          >
            {check.reachable ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
            )}
            <span>{check.message}</span>
          </div>
        )}
        {!configuredNow && canManage && (
          <p className="text-muted-foreground text-xs leading-relaxed">
            Choose a crawler provider above and save, or set{' '}
            <code className="text-foreground font-mono">CRAWL4AI_URL</code> in the environment.
          </p>
        )}
      </div>
    </GlassPanel>
  );
}
