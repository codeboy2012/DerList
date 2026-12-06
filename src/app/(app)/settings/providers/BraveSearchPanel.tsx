'use client';

/**
 * BraveSearchPanel — a small, read-only console for every Brave Search API
 * endpoint DerList supports. It is shown under Settings → Providers when a
 * Brave configuration exists. All calls go through DerList's authenticated
 * server route, so provider keys never reach the browser.
 */
import { useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bot,
  ExternalLink,
  ImageIcon,
  Lightbulb,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  SpellCheck,
  Zap,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type {
  BraveAnswer,
  BraveImageResult,
  BraveLlmContext,
  BraveLocalPoi,
  BraveRichResult,
  BraveSpellCheckResult,
  BraveSuggestion,
  BraveUsageResponse,
  BraveWebSearchResponse,
} from '@/lib/providers/search/brave';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { Input } from '@/components/ui/Input';

type BraveMode =
  | 'web'
  | 'images'
  | 'answers'
  | 'context'
  | 'suggestions'
  | 'spellcheck'
  | 'rich'
  | 'local'
  | 'usage';

const MODES: Array<{ id: BraveMode; label: string; icon: typeof Search; hint: string }> = [
  {
    id: 'web',
    label: 'Web',
    icon: Search,
    hint: 'Ranked web results with optional extra snippets.',
  },
  { id: 'images', label: 'Images', icon: ImageIcon, hint: 'Image results and thumbnails.' },
  { id: 'answers', label: 'Answers', icon: Bot, hint: 'A web-grounded answer with sources.' },
  {
    id: 'context',
    label: 'LLM Context',
    icon: Sparkles,
    hint: 'Extracted page content ready to ground an AI prompt.',
  },
  {
    id: 'suggestions',
    label: 'Suggestions',
    icon: Lightbulb,
    hint: 'Query completions as you type.',
  },
  { id: 'spellcheck', label: 'Spell check', icon: SpellCheck, hint: 'Brave’s corrected query.' },
  { id: 'rich', label: 'Rich', icon: Zap, hint: 'Weather, stocks, sports, currency, and more.' },
  {
    id: 'local',
    label: 'Local',
    icon: MapPin,
    hint: 'Places, addresses, ratings, and descriptions.',
  },
  {
    id: 'usage',
    label: 'Usage',
    icon: BarChart3,
    hint: 'Admin API usage buckets and token totals.',
  },
];

interface BraveSearchPanelProps {
  className?: string;
}

export function BraveSearchPanel({ className }: BraveSearchPanelProps) {
  const [mode, setMode] = useState<BraveMode>('web');
  const [query, setQuery] = useState('');
  const [days, setDays] = useState('7');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<unknown>(null);
  const [tookMs, setTookMs] = useState<number | null>(null);

  const activeMode = MODES.find((entry) => entry.id === mode) ?? MODES[0];
  const needsQuery = mode !== 'usage';

  const run = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (needsQuery && query.trim().length === 0) return;

    setLoading(true);
    setError(null);
    setData(null);
    setTookMs(null);

    const options =
      mode === 'usage'
        ? {
            startingAt: new Date(Date.now() - Number(days) * 24 * 60 * 60 * 1000).toISOString(),
            bucketWidth: '1d',
            limit: Math.max(Number(days), 1),
          }
        : mode === 'web'
          ? { count: 10, extraSnippets: true }
          : mode === 'context'
            ? { maximumNumberOfUrls: 10, maximumNumberOfTokens: 8192 }
            : {};

    try {
      const response = await fetch('/api/providers/brave/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, query: query.trim(), options }),
      });
      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: unknown;
        error?: string;
        tookMs?: number;
      } | null;

      if (!response.ok || !payload?.success) {
        setError(payload?.error || 'Brave Search could not complete that request.');
        return;
      }

      setData(payload.data ?? null);
      setTookMs(typeof payload.tookMs === 'number' ? payload.tookMs : null);
    } catch {
      setError('Could not reach the Brave API route. Check the server logs and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <GlassPanel radius="16px" className={cn('overflow-hidden', className)}>
      <div className="border-border border-b px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">Brave Search API</h3>
              <Badge variant="accent" className="gap-1 text-[10px]">
                <Sparkles className="h-3 w-3" />
                Recommended
              </Badge>
              <Badge variant="secondary" className="text-[10px]">
                Default
              </Badge>
            </div>
            <p className="text-muted-foreground mt-1 text-sm">
              Try every Brave endpoint DerList supports. Results are read-only and keys stay on the
              server.
            </p>
          </div>
          <a
            href="https://api-dashboard.search.brave.com/app/documentation"
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs underline-offset-4 hover:underline"
          >
            Brave API docs
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <div className="border-border overflow-x-auto border-b px-3 py-2">
        <div className="flex w-max gap-1" role="tablist" aria-label="Brave API endpoints">
          {MODES.map((entry) => {
            const Icon = entry.icon;
            const selected = entry.id === mode;
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setMode(entry.id);
                  setData(null);
                  setError(null);
                }}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                  selected
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {entry.label}
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={run} className="space-y-3 px-5 py-4">
        <p className="text-muted-foreground text-xs">{activeMode.hint}</p>

        <div className="flex flex-col gap-2 sm:flex-row">
          {needsQuery ? (
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                mode === 'local'
                  ? 'e.g. coffee shops in Berlin'
                  : mode === 'rich'
                    ? 'e.g. weather in London'
                    : mode === 'spellcheck'
                      ? 'e.g. artifial inteligence'
                      : 'e.g. Keychron Q1 Pro'
              }
              aria-label={`${activeMode.label} query`}
              className="min-w-0 flex-1"
            />
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="brave-usage-days" className="text-muted-foreground text-sm">
                Range
              </label>
              <select
                id="brave-usage-days"
                value={days}
                onChange={(event) => setDays(event.target.value)}
                className="border-border bg-surface text-foreground h-9 rounded-md border px-2 text-sm"
              >
                <option value="1">Last 24 hours</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
            </div>
          )}

          <Button
            type="submit"
            size="sm"
            className="shrink-0"
            disabled={loading || (needsQuery && query.trim().length === 0)}
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            {loading ? 'Calling Brave…' : mode === 'usage' ? 'Load usage' : 'Run'}
          </Button>
        </div>
      </form>

      {(error || data !== null) && (
        <div className="border-border border-t px-5 py-4">
          {error && (
            <div className="border-danger/30 bg-danger/5 text-danger flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {data !== null && (
            <div className="space-y-3">
              <div className="text-muted-foreground flex items-center gap-2 text-[11px]">
                <span>{activeMode.label}</span>
                {tookMs !== null && <span>· {tookMs} ms</span>}
              </div>
              <BraveResult mode={mode} data={data} />
            </div>
          )}
        </div>
      )}
    </GlassPanel>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Result renderers
// ─────────────────────────────────────────────────────────────────────────────

function BraveResult({ mode, data }: { mode: BraveMode; data: unknown }) {
  if (mode === 'web') {
    const web = data as BraveWebSearchResponse;
    return <WebResults data={web} />;
  }
  if (mode === 'images') return <ImageResults results={data as BraveImageResult[]} />;
  if (mode === 'answers') return <AnswerResult answer={data as BraveAnswer} />;
  if (mode === 'context') return <ContextResults data={data as BraveLlmContext} />;
  if (mode === 'suggestions') return <Suggestions results={data as BraveSuggestion[]} />;
  if (mode === 'spellcheck') return <SpellCheckResult result={data as BraveSpellCheckResult} />;
  if (mode === 'rich') {
    const rich = data as { results?: BraveRichResult[]; message?: string | null };
    return <RichResults results={rich.results ?? []} message={rich.message ?? null} />;
  }
  if (mode === 'local') {
    const local = data as {
      results?: BraveLocalPoi[];
      message?: string | null;
      locationIds?: string[];
    };
    return <LocalResults results={local.results ?? []} message={local.message ?? null} />;
  }
  return <UsageResults usage={data as BraveUsageResponse} />;
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-border text-muted-foreground rounded-lg border border-dashed px-4 py-6 text-center text-xs">
      {children}
    </div>
  );
}

function WebResults({ data }: { data: BraveWebSearchResponse }) {
  if (!data.results.length) return <Empty>No web results.</Empty>;
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">
        {data.results.length} result{data.results.length === 1 ? '' : 's'}
        {data.locationIds.length > 0 ? ` · ${data.locationIds.length} local place(s)` : ''}
      </p>
      <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
        {data.results.map((result) => (
          <a
            key={result.url}
            href={result.url}
            target="_blank"
            rel="noreferrer"
            className="border-border bg-card hover:border-accent/50 hover:bg-surface/60 block rounded-lg border p-3 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-foreground text-sm font-medium">{result.title}</p>
              <ExternalLink className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
            </div>
            <p className="text-muted-foreground mt-1 truncate text-xs">
              {result.source ?? hostOf(result.url)}
              {result.pageAge ? ` · ${result.pageAge}` : ''}
            </p>
            {result.description && (
              <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
                {result.description}
              </p>
            )}
          </a>
        ))}
      </div>
    </div>
  );
}

function ImageResults({ results }: { results: BraveImageResult[] }) {
  if (!results.length) return <Empty>No image results.</Empty>;
  return (
    <div className="grid max-h-96 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
      {results.map((image, index) => (
        <a
          key={`${image.url}-${index}`}
          href={image.pageUrl ?? image.url}
          target="_blank"
          rel="noreferrer"
          className="border-border bg-surface group overflow-hidden rounded-lg border"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.thumbnail || image.url}
            alt={image.title || 'Brave image result'}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-28 w-full object-cover transition-transform group-hover:scale-[1.02]"
          />
          <p className="text-muted-foreground truncate px-2 py-1.5 text-[11px]">
            {image.title || image.source || 'Image'}
          </p>
        </a>
      ))}
    </div>
  );
}

function AnswerResult({ answer }: { answer: BraveAnswer }) {
  return (
    <div className="space-y-3">
      <div className="border-border bg-surface/50 rounded-lg border p-3">
        <p className="text-foreground text-sm leading-relaxed whitespace-pre-wrap">
          {answer.content || 'Brave returned an empty answer.'}
        </p>
        <p className="text-muted-foreground mt-2 text-[11px]">Model: {answer.model}</p>
      </div>
      {answer.citations.length > 0 && (
        <div>
          <p className="text-muted-foreground text-xs font-medium">Citations</p>
          <ul className="mt-1 space-y-1">
            {answer.citations.map((citation) => (
              <li key={citation} className="text-xs">
                <a
                  href={citation}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  {citation}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {answer.sources.length > 0 && (
        <div>
          <p className="text-muted-foreground text-xs font-medium">Sources</p>
          <ul className="mt-1 space-y-1">
            {answer.sources.map((source, index) => (
              <li key={`${source.url ?? source.title ?? 'source'}-${index}`} className="text-xs">
                {source.url ? (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent hover:underline"
                  >
                    {source.title || source.url}
                  </a>
                ) : (
                  source.title
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ContextResults({ data }: { data: BraveLlmContext }) {
  const items = data.generic ?? [];
  if (!items.length) return <Empty>No LLM context was returned.</Empty>;
  return (
    <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
      {items.map((item, index) => (
        <div
          key={`${item.url ?? item.title ?? 'context'}-${index}`}
          className="border-border bg-card rounded-lg border p-3"
        >
          <p className="text-foreground text-sm font-medium">
            {item.title || item.url || 'Context source'}
          </p>
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="text-muted-foreground hover:text-accent truncate text-xs hover:underline"
            >
              {item.url}
            </a>
          )}
          <div className="mt-2 space-y-1">
            {item.snippets.slice(0, 3).map((snippet, snippetIndex) => (
              <p
                key={`${index}-${snippetIndex}`}
                className="text-muted-foreground line-clamp-2 text-xs"
              >
                {snippet}
              </p>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Suggestions({ results }: { results: BraveSuggestion[] }) {
  if (!results.length) return <Empty>No suggestions.</Empty>;
  return (
    <div className="flex flex-wrap gap-2">
      {results.map((suggestion) => (
        <span
          key={`${suggestion.query}-${suggestion.type}`}
          className="border-border bg-surface rounded-full border px-3 py-1 text-xs"
          title={suggestion.description}
        >
          {suggestion.query}
        </span>
      ))}
    </div>
  );
}

function SpellCheckResult({ result }: { result: BraveSpellCheckResult }) {
  return (
    <div className="border-border bg-surface/50 rounded-lg border p-3 text-sm">
      <p className="text-muted-foreground text-xs">Original</p>
      <p className="text-foreground">{result.original}</p>
      <p className="text-muted-foreground mt-2 text-xs">Corrected</p>
      <p className="text-foreground">{result.corrected ?? 'No correction suggested.'}</p>
    </div>
  );
}

function RichResults({ results, message }: { results: BraveRichResult[]; message: string | null }) {
  if (!results.length) return <Empty>{message ?? 'No rich results.'}</Empty>;
  return (
    <div className="space-y-2">
      {results.map((result, index) => (
        <details
          key={`${result.subtype}-${index}`}
          className="border-border bg-card rounded-lg border p-3"
        >
          <summary className="cursor-pointer text-sm font-medium">
            {result.subtype}
            <span className="text-muted-foreground ml-2 text-xs">{result.title}</span>
          </summary>
          <pre className="text-muted-foreground mt-2 max-h-64 overflow-auto text-[11px] whitespace-pre-wrap">
            {JSON.stringify(result.data, null, 2)}
          </pre>
        </details>
      ))}
    </div>
  );
}

function LocalResults({ results, message }: { results: BraveLocalPoi[]; message: string | null }) {
  if (!results.length) return <Empty>{message ?? 'No local places.'}</Empty>;
  return (
    <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
      {results.map((poi) => (
        <div key={poi.id} className="border-border bg-card rounded-lg border p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-foreground text-sm font-medium">{poi.title}</p>
            {poi.url && (
              <a
                href={poi.url}
                target="_blank"
                rel="noreferrer"
                className="text-muted-foreground hover:text-accent"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {poi.address && <p className="text-muted-foreground mt-1 text-xs">{poi.address}</p>}
          <div className="text-muted-foreground mt-1 flex flex-wrap gap-2 text-[11px]">
            {poi.rating !== null && <span>★ {poi.rating}</span>}
            {poi.reviewCount !== null && <span>{poi.reviewCount} reviews</span>}
            {poi.priceRange && <span>{poi.priceRange}</span>}
            {poi.phone && <span>{poi.phone}</span>}
          </div>
          {poi.descriptionGenerated ? (
            <p className="text-muted-foreground mt-1 line-clamp-3 text-xs">
              {poi.descriptionGenerated}
            </p>
          ) : (
            poi.description && (
              <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">{poi.description}</p>
            )
          )}
        </div>
      ))}
    </div>
  );
}

function UsageResults({ usage }: { usage: BraveUsageResponse }) {
  const rows = (usage.data ?? []).flatMap((bucket) => bucket.results ?? []);
  const requests = rows.reduce((sum, row) => sum + (row.requests ?? 0), 0);
  const queries = rows.reduce((sum, row) => sum + (row.queries ?? 0), 0);
  const inputTokens = rows.reduce((sum, row) => sum + (row.input_tokens ?? 0), 0);
  const outputTokens = rows.reduce((sum, row) => sum + (row.output_tokens ?? 0), 0);
  const byEndpoint = new Map<string, number>();

  for (const row of rows) {
    const key = row.endpoint || 'all';
    byEndpoint.set(key, (byEndpoint.get(key) ?? 0) + (row.requests ?? 0));
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <UsageStat label="Requests" value={requests} />
        <UsageStat label="Queries" value={queries} />
        <UsageStat label="Input tokens" value={inputTokens} />
        <UsageStat label="Output tokens" value={outputTokens} />
      </div>

      {byEndpoint.size > 0 && (
        <div className="border-border bg-surface/50 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs font-medium">By endpoint</p>
          <div className="mt-1 space-y-1">
            {[...byEndpoint.entries()].map(([endpoint, count]) => (
              <div key={endpoint} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-foreground">{endpoint}</span>
                <span className="text-muted-foreground tabular-nums">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {usage.data_refreshed_at && (
        <p className="text-muted-foreground text-[11px]">
          Last refreshed {new Date(usage.data_refreshed_at).toLocaleString()}.
        </p>
      )}

      {requests === 0 && queries === 0 && inputTokens === 0 && outputTokens === 0 && (
        <Empty>
          No usage recorded in this range. Usage updates every few minutes and needs an Admin API
          key.
        </Empty>
      )}
    </div>
  );
}

function UsageStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border-border bg-surface/50 rounded-lg border px-3 py-2">
      <p className="text-muted-foreground text-[10px] tracking-wide uppercase">{label}</p>
      <p className="text-foreground mt-0.5 text-sm font-semibold tabular-nums">
        {value.toLocaleString()}
      </p>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
