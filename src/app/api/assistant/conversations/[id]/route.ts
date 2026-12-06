import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  const conversation = await prisma.shoppingConversation.findFirst({
    where: { id, userId: user.id },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });

  if (!conversation) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json({ conversation });
}

/**
 * PATCH /api/assistant/conversations/:id
 *
 * Remember the model chosen for an existing conversation. Model changes only
 * affect this conversation; the account default stays untouched.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  let body: { providerConfigId?: unknown; model?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const providerConfigId =
    typeof body.providerConfigId === 'string' && body.providerConfigId.length <= 120
      ? body.providerConfigId
      : undefined;
  const model =
    typeof body.model === 'string' && body.model.trim() && body.model.length <= 200
      ? body.model.trim()
      : undefined;

  if (!providerConfigId && !model) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
  }

  const conversation = await prisma.shoppingConversation.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });

  if (!conversation) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  await prisma.shoppingConversation.update({
    where: { id },
    data: {
      ...(providerConfigId ? { providerConfigId } : {}),
      ...(model ? { model } : {}),
    },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  // Verify ownership before deleting
  const conversation = await prisma.shoppingConversation.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });

  if (!conversation) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  await prisma.shoppingConversation.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
