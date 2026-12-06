/**
 * Shared types for the live AI activity log.
 *
 * These types are intentionally free of server-only imports so the browser
 * component can use them without pulling the log store into client bundles.
 */

export type AiLogStatus = 'running' | 'done' | 'error';

export interface AiLogEntry {
  id: string;
  /** Owner of the request. This field is stripped before sending to a browser. */
  userId: string;
  at: string;
  updatedAt: string;
  status: AiLogStatus;
  scope: string;
  message: string;
  provider?: string;
  model?: string;
  durationMs?: number;
  tokensUsed?: number;
}

export type AiLogClientEntry = Omit<AiLogEntry, 'userId'>;

export interface AiLogSnapshot {
  entries: AiLogClientEntry[];
}
