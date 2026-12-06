'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Loader2, Sparkles, Terminal, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { AiLogClientEntry, AiLogSnapshot } from '@/lib/ai/log-types';

type ConnectionState = 'connecting' | 'live' | 'reconnecting';

const MAX_VISIBLE_ENTRIES = 80;

function mergeEntry(entries: AiLogClientEntry[], incoming: AiLogClientEntry): AiLogClientEntry[] {
  const index = entries.findIndex((entry) => entry.id === incoming.id);
  if (index === -1) {
    return [...entries, incoming].slice(-MAX_VISIBLE_ENTRIES);
  }

  const next = [...entries];
  next[index] = incoming;
  return next;
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDuration(milliseconds: number): string {
  return milliseconds < 1000 ? `${milliseconds} ms` : `${(milliseconds / 1000).toFixed(1)}s`;
}

function formatTokens(tokens: number): string {
  return tokens.toLocaleString();
}

function LogRow({ entry }: { entry: AiLogClientEntry }) {
  const running = entry.status === 'running';
  const failed = entry.status === 'error';

  return (
    <li className="animate-log-in group hover:bg-surface/70 flex gap-2.5 rounded-lg px-2 py-2 transition-colors">
      <span
        className={cn(
          'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
          running && 'border-accent/30 bg-accent/10 text-accent',
          !running && !failed && 'border-success/20 bg-success/10 text-success',
          failed && 'border-danger/20 bg-danger/10 text-danger'
        )}
        aria-hidden
      >
        {running && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {!running && !failed && <Check className="h-3.5 w-3.5" />}
        {failed && <AlertTriangle className="h-3.5 w-3.5" />}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-foreground truncate text-[11px] font-semibold tracking-wide">
            {entry.scope}
          </span>
          {running && (
            <span className="bg-accent/10 text-accent rounded px-1.5 py-0.5 font-mono text-[9px] tracking-wider uppercase">
              live
            </span>
          )}
          <time dateTime={entry.at} className="text-muted ml-auto shrink-0 font-mono text-[9px]">
            {formatTime(entry.at)}
          </time>
        </div>

        <p
          className={cn(
            'mt-0.5 text-[11px] leading-relaxed break-words',
            failed ? 'text-danger' : 'text-muted-foreground'
          )}
        >
          {entry.message}
        </p>

        {(entry.provider ||
          entry.model ||
          entry.durationMs !== undefined ||
          entry.tokensUsed !== undefined) && (
          <div className="text-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[9px]">
            {entry.provider && <span>{entry.provider}</span>}
            {entry.model && <span className="max-w-[13rem] truncate">{entry.model}</span>}
            {entry.durationMs !== undefined && <span>{formatDuration(entry.durationMs)}</span>}
            {entry.tokensUsed !== undefined && <span>{formatTokens(entry.tokensUsed)} tokens</span>}
          </div>
        )}
      </div>
    </li>
  );
}

export function AiLogsDropdown() {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<AiLogClientEntry[]>([]);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [unread, setUnread] = useState(0);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef(open);
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    const source = new EventSource('/api/ai/logs');
    let disposed = false;

    const onSnapshot = (event: Event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as AiLogSnapshot;
        if (!Array.isArray(payload.entries)) return;

        const snapshot = payload.entries.slice(-MAX_VISIBLE_ENTRIES);
        seenRef.current = new Set(snapshot.map((entry) => entry.id));
        setEntries(snapshot);
        setConnection('live');
      } catch {
        // Ignore a malformed frame and keep the stream alive.
      }
    };

    const onLog = (event: Event) => {
      try {
        const entry = JSON.parse((event as MessageEvent).data) as AiLogClientEntry;
        if (!entry || typeof entry.id !== 'string') return;

        const isNew = !seenRef.current.has(entry.id);
        seenRef.current.add(entry.id);
        setEntries((current) => mergeEntry(current, entry));
        if (isNew && !openRef.current) setUnread((count) => count + 1);
      } catch {
        // Ignore a malformed frame and keep the stream alive.
      }
    };

    const onOpen = () => {
      if (!disposed) setConnection('live');
    };
    const onError = () => {
      if (!disposed) setConnection('reconnecting');
    };

    source.addEventListener('snapshot', onSnapshot);
    source.addEventListener('log', onLog);
    source.addEventListener('open', onOpen);
    source.addEventListener('error', onError);

    return () => {
      disposed = true;
      source.close();
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        openRef.current = false;
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !wrapperRef.current?.contains(target)) {
        openRef.current = false;
        setOpen(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const activeCount = entries.reduce(
    (count, entry) => count + (entry.status === 'running' ? 1 : 0),
    0
  );
  const visibleEntries = [...entries].reverse();
  const connectionLabel =
    connection === 'live' ? 'Live' : connection === 'connecting' ? 'Connecting' : 'Reconnecting';
  const connectionDot =
    connection === 'live' ? 'bg-success' : connection === 'connecting' ? 'bg-warning' : 'bg-danger';

  const togglePanel = () => {
    if (open) {
      openRef.current = false;
      setOpen(false);
      return;
    }
    openRef.current = true;
    setUnread(0);
    setOpen(true);
  };

  const closePanel = () => {
    openRef.current = false;
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={togglePanel}
        aria-label="Show Logs"
        aria-expanded={open}
        aria-controls="ai-logs-panel"
        aria-haspopup="dialog"
        title="Live AI activity"
        className={cn(
          'text-muted-foreground hover:border-border-hover hover:text-foreground focus-visible:ring-accent/40 relative inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2',
          open && 'border-border bg-surface text-foreground'
        )}
      >
        <Terminal className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden sm:inline">Show Logs</span>
        {activeCount > 0 ? (
          <span className="bg-success/15 text-success inline-flex h-4 min-w-4 items-center justify-center gap-1 rounded-full px-1 font-mono text-[9px]">
            <span className="bg-success h-1 w-1 animate-pulse rounded-full" aria-hidden />
            {activeCount}
          </span>
        ) : unread > 0 ? (
          <span className="bg-accent/15 text-accent inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[9px]">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
        <ChevronDown
          className={cn(
            'hidden h-3 w-3 transition-transform duration-200 sm:block',
            open && 'rotate-180'
          )}
          aria-hidden
        />
      </button>

      {open && (
        <div
          id="ai-logs-panel"
          role="dialog"
          aria-label="Live AI logs"
          className="border-border bg-card/95 animate-scale-in fixed inset-x-3 top-[4.5rem] z-50 origin-top-right overflow-hidden rounded-xl border shadow-2xl shadow-black/50 backdrop-blur-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[26rem]"
        >
          <div className="border-border/70 relative border-b px-4 py-3">
            {activeCount > 0 && (
              <span
                className="via-accent animate-shimmer absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent"
                aria-hidden
              />
            )}

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="bg-accent/10 text-accent flex h-6 w-6 items-center justify-center rounded-md">
                    <Terminal className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <h2 className="text-sm font-semibold">Show Logs</h2>
                </div>
                <p className="text-muted-foreground mt-1 text-[11px] leading-relaxed">
                  Live AI activity from every part of DerList.
                </p>
              </div>

              <button
                ref={closeRef}
                type="button"
                onClick={closePanel}
                aria-label="Close logs"
                className="text-muted-foreground hover:bg-surface hover:text-foreground focus-visible:ring-accent/40 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>

            <div className="text-muted-foreground mt-2 flex items-center gap-1.5 text-[10px] font-medium">
              <span className={cn('h-1.5 w-1.5 rounded-full', connectionDot)} aria-hidden />
              <span>{connectionLabel}</span>
              <span className="text-muted" aria-hidden>
                ·
              </span>
              <span>
                {activeCount > 0
                  ? `${activeCount} request${activeCount === 1 ? '' : 's'} running`
                  : 'Waiting for AI activity'}
              </span>
            </div>
          </div>

          <div
            className="max-h-[min(60vh,24rem)] overflow-y-auto overscroll-contain p-2"
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
            aria-label="AI activity entries"
          >
            {visibleEntries.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-9 text-center">
                <span className="bg-accent/10 text-accent mb-3 flex h-10 w-10 items-center justify-center rounded-full">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <p className="text-xs font-medium">No AI activity yet</p>
                <p className="text-muted-foreground mt-1 text-[11px] leading-relaxed">
                  Try AI autofill, research a product, or ask the assistant. Requests appear here as
                  they happen.
                </p>
              </div>
            ) : (
              <ul>
                {visibleEntries.map((entry) => (
                  <LogRow key={entry.id} entry={entry} />
                ))}
              </ul>
            )}
          </div>

          <div className="border-border/70 text-muted flex items-center justify-between gap-3 border-t px-4 py-2.5 font-mono text-[9px] tracking-[0.12em] uppercase">
            <span className="inline-flex items-center gap-1.5">
              <span className="bg-accent h-1 w-1 rounded-full" aria-hidden />
              Private to your account
            </span>
            <span>{visibleEntries.length} recent</span>
          </div>
        </div>
      )}
    </div>
  );
}
