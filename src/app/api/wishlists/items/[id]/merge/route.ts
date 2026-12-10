import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { mergeWishlistItems } from '@/lib/duplicates';

export const dynamic = 'force-dynamic';

interface RouteProps {
  params: Promise<{ id: string }>;
}

/** POST /api/wishlists/items/:id/merge — keep :id and fold the source into it. */
export async function POST(request: Request, { params }: RouteProps) {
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

  const sourceId = typeof body.sourceId === 'string' ? body.sourceId : '';
  if (!sourceId) {
    return Response.json({ error: 'sourceId is required.' }, { status: 400 });
  }

  const result = await mergeWishlistItems({ targetId: id, sourceId, userId: user.id });
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 400 });
  }

  revalidatePath(`/wishlists/${result.wishlistId}`);
  revalidatePath('/dashboard');
  revalidatePath('/search');

  return Response.json({ success: true, mergedInto: id, wishlistId: result.wishlistId });
}
