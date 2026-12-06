'use client';

/**
 * Web Search tab — adds products found by a live web search.
 *
 * Brave Search is the default backend. SearchOS-UI's web-search contract
 * (https://github.com/Mr-DS-ML-85/SearchOS-UI) remains available when a
 * gateway is configured. A result is only a URL and snippet: it still goes
 * through the normal ProductEditor review (and Identify) before it is saved.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ExternalLink,
  Globe,
  Loader2,
  Package,
  Search,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ProductEditor } from '@/components/product';
import type { ExistingImportItem } from '@/components/product/ImportBatchReview';

interface SearchOSResult {
  title: string;
  url: string;
  domain: string;
  snippet: string | null;
  score: number | null;
}

interface SearchOSResponse {
  success: boolean;
  code?: string;
  error?: string;
  query?: string;
  results?: SearchOSResult[];
  total?: number | null;
  tookMs?: number | null;
  providers?: string[];
  hasMore?: boolean;
}

interface SearchOSImportTabProps {
  wishlistId: string;
  wishlistTitle: string;
  existingItems: ExistingImportItem[];
  configured: boolean;
}

const SEARCHOS_UI = 'https://github.com/Mr-DS-ML-85/SearchOS-UI';

const SOURCE_LABEL: Record<string, string> = {
  brave: 'Brave',
  serpapi: 'SerpAPI',
  web: 'Web',
  searxng: 'SearXNG',
  google: 'Google',
  tavily: 'Tavily',
  exa: 'Exa',
  jina: 'Jina',
  local: 'Local',
  vector: 'Vector',
  federated: 'Federated',
  federated_web: 'Fed-Web',
};

function normalizeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.hostname.toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return null;
  }
}

function isDuplicate(result: SearchOSResult, existingItems: ExistingImportItem[]): boolean {
  const resultUrl = normalizeUrl(result.url);
  const title = result.title.trim().toLowerCase();
  return existingItems.some((item) => {
    if (resultUrl && normalizeUrl(item.url) === resultUrl) return true;
    return title.length >= 5 && item.title.trim().toLowerCase() === title;
  });
}

export function SearchOSImportTab({
  wishlistId,
  wishlistTitle,
  existingItems,
  configured,
}: SearchOSImportTabProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  const [results, setResults] = useState<SearchOSResult[]>([]);
  const [selected, setSelected] = useState<SearchOSResult | null>(null);
  const [providers, setProviders] = useState<string[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [tookMs, setTookMs] = useState<number | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(!configured);
  const [searched, setSearched] = useState(false);

  // Live suggestions, debounced. Typing an unrelated character must not make
  // the request from an earlier query win the race.
  useEffect(() => {
    const trimmed = query.trim();
    if (!configured || !suggestionsOpen || trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/searchos/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = (await response.json().catch(() => null)) as {
          success?: boolean;
          suggestions?: unknown;
        } | null;
        if (controller.signal.aborted || !response.ok || !data?.success) return;
        if (!Array.isArray(data.suggestions)) return;
        const next = data.suggestions.filter((item): item is string => typeof item === 'string');
        setSuggestions(next);
        setActiveSuggestion(-1);
      } catch {
        // Suggestions are best-effort; a failed request must not affect search.
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, configured, suggestionsOpen]);

  const runSearch = async (searchQuery: string) => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    setQuery(trimmed);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setActiveSuggestion(-1);
    setIsLoading(true);
    setError(null);
    setSetupRequired(false);
    setSelected(null);
    setSearched(true);

    try {
      const response = await fetch(`/api/searchos/search?q=${encodeURIComponent(trimmed)}`);
      const data = (await response.json().catch(() => null)) as SearchOSResponse | null;

      if (!response.ok || !data?.success) {
        setResults([]);
        setProviders([]);
        setTotal(null);
        setTookMs(null);
        setSetupRequired(data?.code === 'not_configured');
        setError(data?.error || 'Web search could not complete that search.');
        return;
      }

      setResults(data.results ?? []);
      setProviders(data.providers ?? []);
      setTotal(data.total ?? data.results?.length ?? 0);
      setTookMs(data.tookMs ?? null);
    } catch {
      setResults([]);
      setProviders([]);
      setTotal(null);
      setTookMs(null);
      setError('Web search could not be reached. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runSearch(query);
  };

  const applySuggestion = (text: string) => {
    setQuery(text);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setActiveSuggestion(-1);
    void runSearch(text);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setSuggestionsOpen(false);
      return;
    }

    if (!suggestionsOpen || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestion((current) => (current + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestion((current) => (current - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter') {
      const suggestion = suggestions[activeSuggestion] ?? suggestions[0];
      if (suggestion) {
        event.preventDefault();
        applySuggestion(suggestion);
      }
    }
  };

  const header = (
    <div>
      <h3 className="text-foreground text-sm font-medium">Web Search</h3>
      <p className="text-muted-foreground mt-0.5 text-xs">
        Search the live web for a product page, then review the result before adding it to{' '}
        {wishlistTitle}. Brave Search is used by default when it is connected.
      </p>
    </div>
  );

  if (!configured) {
    return (
      <div className="space-y-4">
        {header}
        <SetupCard />
      </div>
    );
  }

  if (setupRequired) {
    return (
      <div className="space-y-4">
        {header}
        <SetupCard />
      </div>
    );
  }

  if (selected) {
    const duplicate = isDuplicate(selected, existingItems);

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-foreground text-sm font-medium">Review selected product</h3>
            <p className="text-muted-foreground mt-0.5 text-xs">
              Search result from {selected.domain} via web search. Confirm the match before adding
              it to {wishlistTitle}.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to results
          </Button>
        </div>

        <div className="border-border bg-surface/50 flex items-start gap-2 rounded-lg border px-3 py-2.5">
          <AlertCircle className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p className="text-muted-foreground text-xs">
            Web search results are not AI-verified. Review the name, retailer, price and source URL.
            Use Identify to fill in missing product details.
          </p>
        </div>

        {duplicate && (
          <div className="border-warning/30 bg-warning/5 flex items-start gap-2 rounded-lg border px-3 py-2.5">
            <AlertCircle className="text-warning mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="text-warning text-xs">
              A product with this title or URL is already in this wishlist.
            </p>
          </div>
        )}

        <ProductEditor
          draft={{
            title: selected.title,
            url: selected.url,
            retailer: selected.domain,
            currency: 'USD',
            description: selected.snippet ?? undefined,
          }}
          wishlistId={wishlistId}
          mode="create"
          onSave={() => router.refresh()}
          onCancel={() => setSelected(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {header}

      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="searchos-query" className="text-foreground text-sm font-medium">
          Search the web for a product
        </label>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Input
              ref={inputRef}
              id="searchos-query"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSuggestionsOpen(true);
              }}
              onFocus={() => setSuggestionsOpen(true)}
              onBlur={() => {
                window.setTimeout(() => setSuggestionsOpen(false), 120);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="e.g. Keychron Q1 Pro review, RTX 5070 Ti price"
              autoComplete="off"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen && suggestions.length > 0}
              aria-controls="searchos-suggestions"
              className="w-full"
            />

            {suggestionsOpen && suggestions.length > 0 && (
              <div
                id="searchos-suggestions"
                role="listbox"
                aria-label="Search suggestions"
                className="border-border bg-card absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border shadow-lg"
              >
                {suggestions.map((suggestion, index) => (
                  <button
                    key={suggestion}
                    type="button"
                    role="option"
                    aria-selected={index === activeSuggestion}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      applySuggestion(suggestion);
                    }}
                    className={cn(
                      'hover:bg-surface flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors',
                      index === activeSuggestion && 'bg-surface text-foreground'
                    )}
                  >
                    <Search className="text-muted-foreground h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{suggestion}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Button
            type="submit"
            disabled={isLoading || query.trim().length < 2}
            className="shrink-0"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {isLoading ? 'Searching…' : 'Search'}
          </Button>
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <Globe className="h-3.5 w-3.5" aria-hidden />
          <span>Live web search through Brave or SearchOS.</span>
          <Link
            href="/settings/providers"
            className="hover:text-foreground inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            Manage providers
            <ExternalLink className="h-3 w-3" aria-hidden />
          </Link>
        </div>
      </form>

      {error && (
        <div className="border-danger/30 bg-danger/5 rounded-lg border p-3">
          <div className="text-danger flex items-start gap-2 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <div className="mt-2 pl-6">
            <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
              <Link href="/settings/providers">Open provider settings</Link>
            </Button>
          </div>
        </div>
      )}

      {!error && searched && !isLoading && results.length === 0 && (
        <div className="border-border rounded-lg border border-dashed p-6 text-center">
          <Package className="text-muted-foreground/50 mx-auto h-7 w-7" />
          <p className="text-foreground mt-2 text-sm font-medium">No web results</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Try the exact product name or model number, or paste the product page URL in Product
            URL.
          </p>
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-muted-foreground text-xs">
              {total ?? results.length} result
              {(total ?? results.length) === 1 ? '' : 's'}
              {tookMs != null ? ` in ${(tookMs / 1000).toFixed(2)}s` : ''}
            </p>
            {providers.slice(0, 4).map((provider) => (
              <Badge key={provider} variant="secondary">
                {SOURCE_LABEL[provider] ?? provider}
              </Badge>
            ))}
          </div>

          <div className="max-h-[26rem] space-y-2 overflow-y-auto pr-1">
            {results.map((result, index) => {
              const duplicate = isDuplicate(result, existingItems);
              return (
                <button
                  key={`${result.url}-${index}`}
                  type="button"
                  onClick={() => setSelected(result)}
                  className="border-border bg-card hover:border-accent/50 hover:bg-surface/60 flex w-full min-w-0 items-start gap-3 rounded-lg border p-3 text-left transition-colors"
                >
                  <div className="bg-surface border-border flex h-10 w-10 shrink-0 items-center justify-center rounded border">
                    <Globe className="text-muted-foreground h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-foreground min-w-0 flex-1 truncate text-sm font-medium">
                        {result.title}
                      </p>
                      {duplicate && <Badge variant="warning">Possible duplicate</Badge>}
                      {result.score != null && (
                        <span
                          className="text-muted-foreground font-mono text-[10px]"
                          title="SearchOS relevance score"
                        >
                          {result.score.toFixed(1)}
                        </span>
                      )}
                    </div>

                    <p className="text-muted-foreground mt-1 truncate text-xs">{result.domain}</p>

                    {result.snippet && (
                      <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
                        {result.snippet}
                      </p>
                    )}
                  </div>

                  <ExternalLink className="text-muted-foreground mt-1 h-3.5 w-3.5 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function SetupCard() {
  return (
    <div className="border-border bg-surface/40 rounded-lg border p-4">
      <div className="flex items-start gap-3">
        <div className="bg-accent/10 flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
          <Search className="text-accent h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-foreground text-sm font-medium">Connect a web search provider</p>
          <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
            Brave Search is DerList&apos;s recommended provider and covers web, image, answer, and
            suggestion lookups. Connect it in Settings → Providers. A self-hosted SearchOS gateway
            remains supported as an alternative.
          </p>
          <p className="text-muted-foreground mt-2 text-xs leading-relaxed">
            Results are read-only and still go through the normal product review before they are
            saved. Provider keys stay on the server.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href="/settings/providers">
                <ExternalLink className="h-3.5 w-3.5" />
                Open provider settings
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a href={SEARCHOS_UI} target="_blank" rel="noreferrer">
                SearchOS-UI
              </a>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
