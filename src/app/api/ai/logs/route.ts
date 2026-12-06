/**
 * GET /api/ai/logs — live AI activity for the signed-in account.
 *
 * Sends a bounded snapshot on connect, then one event per AI request start or
 * completion. Entries are user-scoped and never include prompts or credentials.
 */

import type { AiLogClientEntry, AiLogEntry, AiLogSnapshot } from '@/lib/ai/log-types';
import { recentAiLogs, subscribeAiLogs } from '@/lib/ai/logs';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function toClientEntry(entry: AiLogEntry): AiLogClientEntry {
  return {
    id: entry.id,
    at: entry.at,
    updatedAt: entry.updatedAt,
    status: entry.status,
    scope: entry.scope,
    message: entry.message,
    provider: entry.provider,
    model: entry.model,
    durationMs: entry.durationMs,
    tokensUsed: entry.tokensUsed,
  };
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const userId = user.id;
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let ready = false;
      const pending: AiLogEntry[] = [];
      let unsubscribe = () => {};
      const timers: { keepalive?: ReturnType<typeof setInterval> } = {};

      const close = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        if (timers.keepalive) clearInterval(timers.keepalive);
        request.signal.removeEventListener('abort', close);
        try {
          controller.close();
        } catch {
          // The client may already have closed the stream.
        }
      };
      cleanup = close;

      const send = (event: string, data: AiLogSnapshot | AiLogClientEntry) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          close();
        }
      };

      // Queue events that land between subscribing and sending the snapshot.
      // The browser merges by id, so an overlapping entry is harmless.
      unsubscribe = subscribeAiLogs(userId, (entry) => {
        if (!ready) {
          pending.push(entry);
          return;
        }
        send('log', toClientEntry(entry));
      });

      send('snapshot', { entries: recentAiLogs(userId).map(toClientEntry) });
      ready = true;
      for (const entry of pending) send('log', toClientEntry(entry));
      pending.length = 0;

      // The snapshot can fail if the browser disconnected immediately. Do not
      // leave a heartbeat running on an already-closed stream.
      if (closed) return;

      timers.keepalive = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch {
          close();
        }
      }, 15_000);

      if (request.signal.aborted) {
        close();
      } else {
        request.signal.addEventListener('abort', close, { once: true });
      }
    },

    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
