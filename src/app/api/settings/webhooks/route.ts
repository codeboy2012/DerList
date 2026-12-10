import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { parseHttpUrl } from '@/lib/security/url';
import { isWebhookEvent } from '@/lib/webhook-events';
import {
  assertPublicWebhookUrl,
  generateWebhookSecret,
  parseWebhookEvents,
  webhookLimit,
} from '@/lib/webhooks';

export const dynamic = 'force-dynamic';

function noStore(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return noStore({ error: 'Not authenticated.' }, 401);

  const hooks = await prisma.webhook.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      url: true,
      events: true,
      active: true,
      lastDeliveryAt: true,
      lastError: true,
      createdAt: true,
    },
  });

  return noStore({
    webhooks: hooks.map((hook) => ({ ...hook, events: parseWebhookEvents(hook.events) })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return noStore({ error: 'Not authenticated.' }, 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return noStore({ error: 'Send a JSON body.' }, 400);
  }

  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  const url = parseHttpUrl(rawUrl);
  if (!rawUrl || !url) {
    return noStore({ error: 'Enter an absolute http(s) URL.' }, 400);
  }

  try {
    await assertPublicWebhookUrl(url.toString());
  } catch (error) {
    return noStore(
      { error: error instanceof Error ? error.message : 'Webhook URL must be public.' },
      400
    );
  }

  const events = Array.isArray(body.events) ? [...new Set(body.events.filter(isWebhookEvent))] : [];
  if (events.length === 0) {
    return noStore({ error: 'Choose at least one event.' }, 400);
  }

  const count = await prisma.webhook.count({ where: { userId: user.id } });
  if (count >= webhookLimit()) {
    return noStore(
      { error: `You can add up to ${webhookLimit()} webhooks. Delete one first.` },
      400
    );
  }

  const secret = generateWebhookSecret();
  const hook = await prisma.webhook.create({
    data: {
      userId: user.id,
      url: url.toString(),
      secret,
      events: JSON.stringify(events),
      active: true,
    },
    select: { id: true, url: true, events: true, active: true, createdAt: true },
  });

  return noStore(
    {
      webhook: {
        ...hook,
        events: parseWebhookEvents(hook.events),
        lastDeliveryAt: null,
        lastError: null,
      },
      // Shown once so the user can verify signatures. HMAC signing needs the
      // original value, so it is stored in the database and never returned by
      // the list endpoint.
      secret,
    },
    201
  );
}
