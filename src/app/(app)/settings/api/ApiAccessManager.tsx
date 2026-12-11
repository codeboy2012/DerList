'use client';

import { useState, type FormEvent } from 'react';
import { Check, Copy, Globe, KeyRound, Loader2, Play, Plus, Trash2, Webhook } from 'lucide-react';
import { WEBHOOK_EVENTS } from '@/lib/webhook-events';
import { Button } from '@/components/ui/Button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { Input } from '@/components/ui/Input';

interface TokenRow {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

interface WebhookRow {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  lastDeliveryAt: string | null;
  lastError: string | null;
}

interface CrawlQuotaView {
  limit: number;
  used: number;
  remaining: number;
  resetAt: string;
}

interface ApiAccessManagerProps {
  baseUrl: string;
  initialTokens: TokenRow[];
  initialWebhooks: WebhookRow[];
  crawlQuota: CrawlQuotaView;
}

function formatWhen(value: string | null): string {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function eventLabel(id: string): string {
  return WEBHOOK_EVENTS.find((event) => event.id === id)?.label ?? id;
}

export function ApiAccessManager({
  baseUrl,
  initialTokens,
  initialWebhooks,
  crawlQuota,
}: ApiAccessManagerProps) {
  const [tokens, setTokens] = useState(initialTokens);
  const [webhooks, setWebhooks] = useState(initialWebhooks);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [newSecret, setNewSecret] = useState<{ url: string; secret: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, string>>({});
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'item.created',
    'price.target',
    'stock.back',
  ]);

  const crawlPercent = Math.min(
    100,
    Math.round((crawlQuota.used / Math.max(1, crawlQuota.limit)) * 100)
  );

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((current) => (current === key ? null : current)), 1800);
    } catch {
      setError('Could not copy. Select the text and copy it by hand.');
    }
  }

  async function createToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy('token-create');
    setError(null);

    try {
      const response = await fetch('/api/settings/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: String(data.get('name') ?? '') }),
      });
      const payload = (await response.json().catch(() => null)) as {
        token?: string;
        item?: TokenRow;
        error?: string;
      } | null;

      if (!response.ok || !payload?.token || !payload.item) {
        setError(payload?.error ?? 'Could not create the token.');
        return;
      }

      setNewToken(payload.token);
      setTokens((current) => [payload.item as TokenRow, ...current]);
      form.reset();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(null);
    }
  }

  async function revokeToken(id: string) {
    setBusy(`token-${id}`);
    setError(null);
    try {
      const response = await fetch(`/api/settings/tokens/${id}`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error ?? 'Could not revoke the token.');
        return;
      }
      setTokens((current) => current.filter((token) => token.id !== id));
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(null);
    }
  }

  async function createWebhook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy('hook-create');
    setError(null);

    try {
      const response = await fetch('/api/settings/webhooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: String(data.get('url') ?? ''),
          events: selectedEvents,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        secret?: string;
        webhook?: WebhookRow;
        error?: string;
      } | null;

      if (!response.ok || !payload?.secret || !payload.webhook) {
        setError(payload?.error ?? 'Could not add the webhook.');
        return;
      }

      setNewSecret({ url: payload.webhook.url, secret: payload.secret });
      setWebhooks((current) => [payload.webhook as WebhookRow, ...current]);
      form.reset();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleWebhook(hook: WebhookRow) {
    setBusy(`hook-${hook.id}`);
    setError(null);
    try {
      const response = await fetch(`/api/settings/webhooks/${hook.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !hook.active }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error ?? 'Could not update the webhook.');
        return;
      }
      setWebhooks((current) =>
        current.map((entry) => (entry.id === hook.id ? { ...entry, active: !entry.active } : entry))
      );
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(null);
    }
  }

  async function deleteWebhook(id: string) {
    setBusy(`hook-${id}`);
    setError(null);
    try {
      const response = await fetch(`/api/settings/webhooks/${id}`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error ?? 'Could not delete the webhook.');
        return;
      }
      setWebhooks((current) => current.filter((hook) => hook.id !== id));
    } catch {
      setError('Could not reach the server.');
    } finally {
      setBusy(null);
    }
  }

  async function testWebhook(id: string) {
    setBusy(`test-${id}`);
    setError(null);
    try {
      const response = await fetch(`/api/settings/webhooks/${id}/test`, { method: 'POST' });
      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      setTestResult((current) => ({
        ...current,
        [id]: payload?.success
          ? 'Test delivery succeeded.'
          : (payload?.error ?? 'Test delivery failed.'),
      }));
    } catch {
      setTestResult((current) => ({ ...current, [id]: 'Could not reach the server.' }));
    } finally {
      setBusy(null);
    }
  }

  function toggleEvent(id: string, checked: boolean) {
    setSelectedEvents((current) =>
      checked ? [...new Set([...current, id])] : current.filter((event) => event !== id)
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {error && (
        <p
          role="alert"
          className="border-danger/30 bg-danger/5 text-danger rounded-lg border px-3 py-2 text-xs"
        >
          {error}
        </p>
      )}

      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe className="text-accent h-4 w-4" aria-hidden />
            Crawl4AI API
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-muted-foreground text-xs leading-relaxed">
            Read any public product page through the shared Crawl4AI crawler. Use a personal API
            token from below. The API reads a URL; it does not search by product name.
          </p>

          <div className="flex flex-col gap-1.5">
            <span className="text-foreground text-xs font-medium">Endpoint</span>
            <div className="flex flex-wrap items-center gap-2">
              <code className="border-border bg-background min-w-0 flex-1 overflow-x-auto rounded border px-2 py-1.5 text-[11px]">
                {baseUrl}/api/v1/crawl
              </code>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => copy(`${baseUrl}/api/v1/crawl`, 'crawl-endpoint')}
                className="gap-1.5"
              >
                {copied === 'crawl-endpoint' ? (
                  <Check className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                )}
                {copied === 'crawl-endpoint' ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>

          <pre className="border-border bg-background overflow-x-auto rounded-md border p-3 text-[11px]">
            <code>{`curl -X POST "${baseUrl}/api/v1/crawl" \\\n  -H "Authorization: Bearer dl_…" \\\n  -H "Content-Type: application/json" \\\n  -d '{"url":"https://example.com/product"}'`}</code>
          </pre>

          <div className="flex flex-col gap-2">
            <div className="text-muted-foreground flex items-center justify-between text-xs">
              <span>Today</span>
              <span>
                {crawlQuota.used.toLocaleString()} / {crawlQuota.limit.toLocaleString()}
              </span>
            </div>
            <div className="bg-surface h-2 overflow-hidden rounded-full">
              <div className="bg-accent h-full" style={{ width: `${crawlPercent}%` }} />
            </div>
            <p className="text-muted-foreground text-[11px]">
              {crawlQuota.remaining.toLocaleString()} requests left. Resets at 00:00 UTC (
              {formatWhen(crawlQuota.resetAt)}).
            </p>
          </div>
        </CardContent>
      </GlassPanel>

      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="text-accent h-4 w-4" aria-hidden />
            Personal API tokens
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="text-muted-foreground flex flex-col gap-2 text-xs leading-relaxed">
            <p>
              Send a token as <code className="text-foreground">Authorization: Bearer …</code>. Read
              endpoints: <code className="text-foreground">/api/v1/me</code>,{' '}
              <code className="text-foreground">/api/v1/wishlists</code>, and{' '}
              <code className="text-foreground">/api/v1/products/&lt;id&gt;</code>.
            </p>
            <pre className="border-border bg-background overflow-x-auto rounded-md border p-3 text-[11px]">
              <code>{`curl -H "Authorization: Bearer dl_…" ${baseUrl}/api/v1/wishlists`}</code>
            </pre>
          </div>

          {newToken && (
            <div className="border-success/30 bg-success/[0.04] rounded-lg border p-3">
              <p className="text-foreground text-xs font-medium">
                Copy this token now. It will not be shown again.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="border-border bg-background min-w-0 flex-1 overflow-x-auto rounded border px-2 py-1.5 text-[11px]">
                  {newToken}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => copy(newToken, 'new-token')}
                  className="gap-1.5"
                >
                  {copied === 'new-token' ? (
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {copied === 'new-token' ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          )}

          <form onSubmit={createToken} className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-foreground text-xs font-medium">Token name</span>
              <Input name="name" maxLength={60} placeholder="Home Assistant" className="h-9" />
            </label>
            <Button type="submit" size="sm" disabled={busy === 'token-create'} className="gap-1.5">
              {busy === 'token-create' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden />
              )}
              Create token
            </Button>
          </form>

          {tokens.length === 0 ? (
            <p className="text-muted-foreground text-xs">No active tokens.</p>
          ) : (
            <ul className="divide-border flex flex-col divide-y">
              {tokens.map((token) => (
                <li key={token.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">{token.name}</p>
                    <p className="text-muted-foreground font-mono text-[11px]">
                      {token.tokenPrefix} · Created {formatWhen(token.createdAt)} · Last used{' '}
                      {formatWhen(token.lastUsedAt)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-danger gap-1.5"
                    disabled={busy === `token-${token.id}`}
                    onClick={() => revokeToken(token.id)}
                  >
                    {busy === `token-${token.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    )}
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </GlassPanel>

      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Webhook className="text-accent h-4 w-4" aria-hidden />
            Webhooks
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <p className="text-muted-foreground text-xs leading-relaxed">
            DerList sends a JSON POST to your URL. Each request carries{' '}
            <code className="text-foreground">X-DerList-Event</code> and{' '}
            <code className="text-foreground">X-DerList-Signature</code> (HMAC-SHA256 of the raw
            body). Private and local addresses are refused.
          </p>

          {newSecret && (
            <div className="border-success/30 bg-success/[0.04] rounded-lg border p-3">
              <p className="text-foreground text-xs font-medium">
                Signing secret for {newSecret.url}. Copy it now; it will not be shown again.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="border-border bg-background min-w-0 flex-1 overflow-x-auto rounded border px-2 py-1.5 text-[11px]">
                  {newSecret.secret}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => copy(newSecret.secret, 'new-secret')}
                  className="gap-1.5"
                >
                  {copied === 'new-secret' ? (
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {copied === 'new-secret' ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          )}

          <form onSubmit={createWebhook} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-foreground text-xs font-medium">Endpoint URL</span>
              <Input
                name="url"
                type="url"
                required
                placeholder="https://example.com/derlist-hook"
                className="h-9"
              />
            </label>

            <fieldset className="flex flex-col gap-2">
              <legend className="text-foreground text-xs font-medium">Events</legend>
              <div className="flex flex-wrap gap-3">
                {WEBHOOK_EVENTS.map((event) => (
                  <label
                    key={event.id}
                    className="text-muted-foreground flex items-center gap-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedEvents.includes(event.id)}
                      onChange={(input) => toggleEvent(event.id, input.target.checked)}
                      className="accent-accent h-3.5 w-3.5"
                    />
                    {event.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <Button
                type="submit"
                size="sm"
                disabled={busy === 'hook-create' || selectedEvents.length === 0}
                className="gap-1.5"
              >
                {busy === 'hook-create' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                )}
                Add webhook
              </Button>
            </div>
          </form>

          {webhooks.length === 0 ? (
            <p className="text-muted-foreground text-xs">No webhooks yet.</p>
          ) : (
            <ul className="divide-border flex flex-col divide-y">
              {webhooks.map((hook) => (
                <li key={hook.id} className="flex flex-col gap-2 py-3 first:pt-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-sm font-medium">{hook.url}</p>
                      <p className="text-muted-foreground mt-0.5 text-[11px]">
                        {hook.events.map(eventLabel).join(' · ') || 'No events'} · Last delivery{' '}
                        {formatWhen(hook.lastDeliveryAt)}
                      </p>
                      {hook.lastError && (
                        <p className="text-danger mt-1 text-[11px]">Last error: {hook.lastError}</p>
                      )}
                    </div>
                    <span
                      className={
                        hook.active
                          ? 'bg-success/10 text-success rounded-full px-2 py-0.5 text-[10px] font-medium'
                          : 'bg-surface text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium'
                      }
                    >
                      {hook.active ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 text-[11px]"
                      onClick={() => toggleWebhook(hook)}
                      disabled={busy === `hook-${hook.id}`}
                    >
                      {hook.active ? 'Pause' : 'Resume'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1.5 text-[11px]"
                      onClick={() => testWebhook(hook.id)}
                      disabled={busy === `test-${hook.id}`}
                    >
                      {busy === `test-${hook.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                      ) : (
                        <Play className="h-3 w-3" aria-hidden />
                      )}
                      Send test
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-danger h-7 gap-1.5 text-[11px]"
                      onClick={() => deleteWebhook(hook.id)}
                      disabled={busy === `hook-${hook.id}`}
                    >
                      <Trash2 className="h-3 w-3" aria-hidden />
                      Delete
                    </Button>
                    {testResult[hook.id] && (
                      <span className="text-muted-foreground text-[11px]" aria-live="polite">
                        {testResult[hook.id]}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </GlassPanel>
    </div>
  );
}
