/**
 * POST /api/assistant/query
 *
 * Shopping assistant endpoint. Handles conversational queries, tool execution,
 * and returns the AI response. Pass `stream: true` to receive newline-delimited
 * JSON activity events while the assistant works, followed by a final `done`
 * event.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { checkRateLimit } from '@/lib/security/rate-limit';
import type { AssistantEvent } from '@/lib/services/assistant';
import { createServices } from '@/lib/services/create';

interface QueryBody {
  message?: string;
  conversationId?: string;
  providerConfigId?: string;
  model?: string;
  stream?: boolean;
}

function optionalString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : undefined;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: QueryBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const rate = checkRateLimit(`ai:assistant:${user.id}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many assistant requests. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const { message, conversationId, stream: wantsStream } = body;
  const providerConfigId = optionalString(body.providerConfigId, 120);
  const model = optionalString(body.model, 200);

  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
  }

  if (message.length > 4000) {
    return NextResponse.json({ error: 'Message too long (max 4000 chars).' }, { status: 400 });
  }

  const { assistant } = createServices();

  if (wantsStream) {
    const encoder = new TextEncoder();
    const responseStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const send = (event: AssistantEvent | Record<string, unknown>) => {
          if (closed) return;
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        };

        try {
          const response = await assistant.handleMessage(user.id, message.trim(), conversationId, {
            providerConfigId,
            model,
            onEvent: send,
          });
          send({ type: 'done', ...response });
        } catch (error) {
          console.error('Assistant stream error:', error);
          send({
            type: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Assistant request failed. Please try again.',
          });
        } finally {
          closed = true;
          controller.close();
        }
      },
    });

    return new Response(responseStream, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
      },
    });
  }

  try {
    const response = await assistant.handleMessage(user.id, message.trim(), conversationId, {
      providerConfigId,
      model,
    });

    return NextResponse.json({
      success: true,
      message: response.message,
      products: response.products,
      conversationId: response.conversationId,
      toolResults: response.toolResults,
      activity: response.activity,
      model: response.model,
      provider: response.provider,
    });
  } catch (error) {
    console.error('Assistant error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Assistant request failed.',
      },
      { status: 500 }
    );
  }
}
