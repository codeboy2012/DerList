'use client';

/**
 * Crawl4AIApiKey — the account's own key for the shared self-hosted crawler.
 *
 * Every account gets one at signup; accounts that predate the feature see a
 * "Set up Crawl4AI API" button here. The plaintext is fetched only when the
 * account reveals it, and regenerating invalidates the old key immediately.
 */
import { useState } from 'react';
import { GlassButton } from '@zakisheriff/liquid-glass';
import { Copy, KeyRound, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { useToast } from '@/components/ui/Toast';

interface Crawl4AIApiKeyProps {
  hasKey: boolean;
  prefix: string | null;
  endpoint: string;
}

interface KeyResponse {
  hasKey: boolean;
  key?: string;
  prefix?: string;
  createdAt?: string;
}

export function Crawl4AIApiKey({ hasKey, prefix, endpoint }: Crawl4AIApiKeyProps) {
  const toast = useToast();
  const [active, setActive] = useState(hasKey);
  const [keyPrefix, setKeyPrefix] = useState(prefix);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<'setup' | 'reveal' | 'rotate' | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);

  const requestKey = async (regenerate: boolean): Promise<KeyResponse> => {
    const response = await fetch('/api/crawl4ai/key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regenerate }),
    });
    const data = (await response.json().catch(() => ({}))) as KeyResponse & { error?: string };
    if (!response.ok) throw new Error(data.error || 'Could not create the key.');
    return data;
  };

  const handleSetup = async () => {
    setBusy('setup');
    try {
      const data = await requestKey(false);
      setKey(data.key ?? null);
      setKeyPrefix(data.prefix ?? null);
      setActive(true);
      toast.success('Crawl4AI API key ready.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create the key.');
    } finally {
      setBusy(null);
    }
  };

  const handleReveal = async () => {
    setBusy('reveal');
    try {
      const response = await fetch('/api/crawl4ai/key', { cache: 'no-store' });
      const data = (await response.json().catch(() => ({}))) as KeyResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not read the key.');
      if (!data.hasKey || !data.key) throw new Error('No key yet. Set one up first.');
      setKey(data.key);
      setKeyPrefix(data.prefix ?? null);
      setActive(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not read the key.');
    } finally {
      setBusy(null);
    }
  };

  const handleCopy = async () => {
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      toast.success('API key copied.');
    } catch {
      toast.error('Copy failed — select the key and copy it manually.');
    }
  };

  const handleRotate = async () => {
    if (!confirmRotate) {
      setConfirmRotate(true);
      return;
    }
    setBusy('rotate');
    try {
      const data = await requestKey(true);
      setKey(data.key ?? null);
      setKeyPrefix(data.prefix ?? null);
      setActive(true);
      setConfirmRotate(false);
      toast.success('New key created — the old one stopped working.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not rotate the key.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <GlassPanel padding="20px" radius="16px" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="bg-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-md">
            <KeyRound className="text-muted-foreground h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Crawl4AI API key</h2>
              <Badge variant={active ? 'success' : 'secondary'}>
                {active ? 'Active' : 'Not set up'}
              </Badge>
            </div>
            <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
              Use this account key as the Bearer token when calling the shared self-hosted crawler
              from another app. DerList verifies it, so only active accounts get through.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-sm font-medium">Shared crawler</span>
        <p className="text-muted-foreground border-border bg-surface/40 rounded-md border px-3 py-2 font-mono text-sm break-all">
          {endpoint}
        </p>
      </div>

      {key ? (
        <div className="space-y-1.5">
          <span className="text-sm font-medium">Your key</span>
          <div className="border-border bg-surface/40 flex items-center gap-2 rounded-md border px-3 py-2">
            <code className="min-w-0 flex-1 truncate font-mono text-sm">{key}</code>
            <GlassButton
              variant="clear"
              size="sm"
              onClick={() => void handleCopy()}
              icon={<Copy className="h-3.5 w-3.5" />}
            >
              Copy
            </GlassButton>
          </div>
          <p className="text-muted-foreground text-xs">
            Keep it private. Regenerating stops the previous key from working.
          </p>
        </div>
      ) : (
        <div className="border-border bg-surface/40 flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2">
          <p className="text-muted-foreground font-mono text-sm">
            {active && keyPrefix ? `${keyPrefix}…` : 'No key yet'}
          </p>
          {active && (
            <GlassButton
              variant="clear"
              size="sm"
              onClick={() => void handleReveal()}
              disabled={busy !== null}
              icon={
                busy === 'reveal' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )
              }
            >
              Reveal key
            </GlassButton>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!active ? (
          <GlassButton
            variant="filled"
            tint="var(--accent)"
            size="sm"
            onClick={() => void handleSetup()}
            disabled={busy !== null}
            icon={
              busy === 'setup' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )
            }
          >
            Set up Crawl4AI API
          </GlassButton>
        ) : (
          <GlassButton
            variant="clear"
            size="sm"
            onClick={() => void handleRotate()}
            disabled={busy !== null}
            icon={
              busy === 'rotate' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )
            }
          >
            {confirmRotate ? 'Confirm regenerate' : 'Regenerate key'}
          </GlassButton>
        )}
        {confirmRotate && (
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground text-xs underline"
            onClick={() => setConfirmRotate(false)}
          >
            Cancel
          </button>
        )}
        <p className="text-muted-foreground text-xs">Created automatically with your account.</p>
      </div>
    </GlassPanel>
  );
}
