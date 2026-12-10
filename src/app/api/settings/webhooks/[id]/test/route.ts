import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { sendWebhook } from '@/lib/webhooks';

export const dynamic = 'force-dynamic';

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, { params }: RouteProps) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { id } = await params;
  const hook = await prisma.webhook.findFirst({
    where: { id, userId: user.id },
    select: { id: true, url: true, secret: true },
  });

  if (!hook) {
    return Response.json({ error: 'Webhook not found.' }, { status: 404 });
  }

  const result = await sendWebhook(hook, 'test', {
    message: 'This is a test delivery from DerList.',
    username: user.username,
  });

  return Response.json(
    {
      success: result.ok,
      error: result.ok ? undefined : result.error,
      status: result.status,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
