/**
 * Live AI activity store.
 *
 * Provider calls are short-lived and user-scoped, so a bounded in-memory ring
 * per account is enough: no database write on the hot path, and no chance of
 * persisting prompts or provider credentials. The SSE route reads this store;
 * ProviderManager writes to it through instrument-provider.ts.
 *
 * This module is server-only by usage. It deliberately has no Node-only imports
 * so it can be exercised by the Vitest suite.
 */

import type { AiLogEntry, AiLogStatus } from './log-types';

const MAX_ENTRIES_PER_USER = 80;
const MAX_MESSAGE_LENGTH = 220;
const MAX_SCOPE_LENGTH = 40;
const MAX_PROVIDER_LENGTH = 60;
const MAX_MODEL_LENGTH = 80;

type AiLogListener = (entry: AiLogEntry) => void;

interface AiLogStore {
  byUser: Map<string, AiLogEntry[]>;
  listeners: Map<string, Set<AiLogListener>>;
  sequence: number;
}

type GlobalWithAiLogs = typeof globalThis & {
  __derlistAiLogStore?: AiLogStore;
};

function getStore(): AiLogStore {
  const globalStore = globalThis as GlobalWithAiLogs;
  if (!globalStore.__derlistAiLogStore) {
    globalStore.__derlistAiLogStore = {
      byUser: new Map(),
      listeners: new Map(),
      sequence: 0,
    };
  }
  return globalStore.__derlistAiLogStore;
}

function createId(store: AiLogStore): string {
  store.sequence += 1;
  return `ai-${Date.now().toString(36)}-${store.sequence.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/** Remove common credential shapes from anything shown in the log panel. */
function redact(value: string): string {
  return value
    .replace(/\b(?:sk-or-|sk-ant-|sk-|gsk_|xai-)[A-Za-z0-9_-]{6,}/gi, '[redacted]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/([?&](?:key|api_key|api-key|token)=)[^&\s"']+/gi, '$1[redacted]')
    .replace(
      /("?(?:api[_-]?key|apiKey|authorization|secret|token)"?\s*[:=]\s*)"?[^",}\s]+"?/gi,
      '$1[redacted]'
    );
}

function clean(value: string, maxLength: number): string {
  const text = redact(value).replace(/\s+/g, ' ').trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

function emit(userId: string, entry: AiLogEntry): void {
  const listeners = getStore().listeners.get(userId);
  if (!listeners) return;

  for (const listener of [...listeners]) {
    try {
      listener({ ...entry });
    } catch {
      // A disconnected SSE client must never break the AI request.
    }
  }
}

export interface StartAiLogInput {
  userId: string;
  scope: string;
  provider?: string;
  model?: string;
  message?: string;
}

export interface FinishAiLogInput {
  status: Exclude<AiLogStatus, 'running'>;
  message?: string;
  model?: string;
  durationMs?: number;
  tokensUsed?: number;
}

/**
 * Start a request entry. The same entry is updated when the request finishes,
 * so the panel shows one row instead of a start row and a separate result row.
 */
export function startAiLog(input: StartAiLogInput): AiLogEntry {
  const store = getStore();
  const now = new Date().toISOString();
  const entry: AiLogEntry = {
    id: createId(store),
    userId: input.userId,
    at: now,
    updatedAt: now,
    status: 'running',
    scope: clean(input.scope, MAX_SCOPE_LENGTH) || 'AI',
    message: clean(input.message ?? 'Request started', MAX_MESSAGE_LENGTH),
    ...(input.provider ? { provider: clean(input.provider, MAX_PROVIDER_LENGTH) } : {}),
    ...(input.model ? { model: clean(input.model, MAX_MODEL_LENGTH) } : {}),
  };

  const entries = store.byUser.get(input.userId) ?? [];
  entries.push(entry);
  if (entries.length > MAX_ENTRIES_PER_USER) {
    entries.splice(0, entries.length - MAX_ENTRIES_PER_USER);
  }
  store.byUser.set(input.userId, entries);
  emit(input.userId, entry);

  return { ...entry };
}

/** Finish or fail an entry. Returns null when the entry is not owned by the user. */
export function finishAiLog(
  id: string,
  userId: string,
  input: FinishAiLogInput
): AiLogEntry | null {
  const store = getStore();
  const entries = store.byUser.get(userId);
  const entry = entries?.find((candidate) => candidate.id === id);
  if (!entry) return null;

  entry.status = input.status;
  entry.updatedAt = new Date().toISOString();
  entry.message = clean(
    input.message ?? (input.status === 'error' ? 'Request failed' : 'Response received'),
    MAX_MESSAGE_LENGTH
  );
  if (input.model) entry.model = clean(input.model, MAX_MODEL_LENGTH);
  if (typeof input.durationMs === 'number') entry.durationMs = input.durationMs;
  if (typeof input.tokensUsed === 'number') entry.tokensUsed = input.tokensUsed;

  emit(userId, entry);
  return { ...entry };
}

/** Newest last. The SSE route sends this as its initial snapshot. */
export function recentAiLogs(userId: string): AiLogEntry[] {
  return (getStore().byUser.get(userId) ?? []).map((entry) => ({ ...entry }));
}

/** Subscribe to future starts and completions for one account. */
export function subscribeAiLogs(userId: string, listener: AiLogListener): () => void {
  const store = getStore();
  const listeners = store.listeners.get(userId) ?? new Set<AiLogListener>();
  listeners.add(listener);
  store.listeners.set(userId, listeners);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) store.listeners.delete(userId);
  };
}

/** @internal Test helper: clear state without leaving stale subscriptions. */
export function __resetAiLogsForTests(): void {
  const store = getStore();
  store.byUser.clear();
  store.listeners.clear();
  store.sequence = 0;
}
