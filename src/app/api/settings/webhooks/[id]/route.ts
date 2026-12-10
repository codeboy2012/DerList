import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { parseHttpUrl } from '@/lib/security/url';
import { isWebhookEvent } from '@/lib/webhook-events';
import { assertPublicWebhookUrl } from '@/lib/webhooks';

export const dynamic = 'force-dynamic';

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteProps) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'Send a JSON body.' }, { status: 400 });
  }

  const data: { active?: boolean; url?: string; events?: string } = {};

  if (typeof body.active === 'boolean') data.active = body.active;

  if (typeof body.url === 'string') {
    const url = parseHttpUrl(body.url.trim());
    if (!url) {
      return Response.json({ error: 'Enter an absolute http(s) URL.' }, { status: 400 });
    }
    try {
      await assertPublicWebhookUrl(url.toString());
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'Webhook URL must be public.' },
        { status: 400 }
      );
    }
    data.url = url.toString();
  }

  if (Array.isArray(body.events)) {
    const events = [...new Set(body.events.filter(isWebhookEvent))];
    if (events.length === 0) {
      return Response.json({ error: 'Choose at least one event.' }, { status: 400 });
    }
    data.events = JSON.stringify(events);
  }

  if (Object.keys(data).length === 0) {
    return Response.json({ error: 'Nothing to update.' }, { status: 400 });
  }

  await prisma.webhook.updateMany({ where: { id, userId: user.id }, data });
  return Response.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(_request: Request, { params }: RouteProps) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { id } = await params;
  await prisma.webhook.deleteMany({ where: { id, userId: user.id } });

  return Response.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
}
