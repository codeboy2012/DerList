'use client';

/**
 * Crawl4AIStatus — instance-wide crawler status for the Providers settings.
 *
 * Shows whether Crawl4AI is configured, which deployment mode it uses, and
 * whether it answered its health check. The check runs on mount and can be
 * repeated with the Test button. No credentials are ever sent to the browser.
 */
import { useCallback, useEffect, useState } from 'react';
import { GlassButton } from '@zakisheriff/liquid-glass';
import { AlertCircle, Check, Globe, Loader2, Power } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/Badge';
import { GlassPanel } from '@/components/ui/GlassPanel';

type Crawl4AIMode = 'self-hosted' | 'cloud' | null;

type CheckState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'done'; reachable: boolean; latencyMs: number; message: string };

const CLIENT_TIMEOUT_MS = 12_000;

const MODE_LABELS: Record<Exclude<Crawl4AIMode, null>, string> = {
  'self-hosted': 'Self-hosted',
  cloud: 'Crawl4AI Cloud',
};

interface Crawl4AIStatusProps {
  configured: boolean;
  mode: Crawl4AIMode;
}

export function Crawl4AIStatus({ configured, mode }: Crawl4AIStatusProps) {
  // A configured crawler is checked automatically, so start in the checking
  // state instead of setting it from inside the mount effect.
  const [check, setCheck] = useState<CheckState>(() =>
    configured ? { status: 'checking' } : { status: 'idle' }
  );

  const runCheck = useCallback(async () => {
    if (!configured) return;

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
  }, [configured]);

  useEffect(() => {
    if (!configured) return;
    // Defer the probe so the settings page can paint first.
    const timer = setTimeout(() => void runCheck(), 0);
    return () => clearTimeout(timer);
  }, [configured, runCheck]);

  const handleTest = () => {
    setCheck({ status: 'checking' });
    void runCheck();
  };

  const badge = !configured
    ? { variant: 'secondary' as const, label: 'Not configured' }
    : check.status === 'checking'
      ? { variant: 'secondary' as const, label: 'Checking' }
      : check.status === 'done'
        ? check.reachable
          ? { variant: 'success' as const, label: 'Reachable' }
          : { variant: 'danger' as const, label: 'Unreachable' }
        : { variant: 'secondary' as const, label: 'Not checked' };

  return (
    <GlassPanel padding="20px" radius="16px" className="space-y-4">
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
              Preferred crawler for imports, identification and price sync. AI chat and AI research
              keep their direct page reads.
            </p>
          </div>
        </div>

        <GlassButton
          variant="clear"
          size="sm"
          onClick={handleTest}
          disabled={!configured || check.status === 'checking'}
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

      <div className="border-border flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Mode</span>
          <span className="font-medium">{mode ? MODE_LABELS[mode] : '—'}</span>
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
        {!configured && (
          <p className="text-muted-foreground text-xs leading-relaxed">
            Set <code className="text-foreground font-mono">CRAWL4AI_URL</code> and, when your
            deployment requires it,{' '}
            <code className="text-foreground font-mono">CRAWL4AI_API_KEY</code>, then restart the
            app. Self-hosted and Cloud setup are described in the README.
          </p>
        )}
      </div>
    </GlassPanel>
  );
}
