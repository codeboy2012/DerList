import { getCurrentUser } from '@/lib/auth';
import { duplicateGroupsForCollection } from '@/lib/duplicates';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: RouteProps) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { id } = await params;

  const wishlist = await prisma.wishlist.findFirst({
    where: { id, ownerId: user.id },
    select: { id: true },
  });
  if (!wishlist) {
    return Response.json({ error: 'Collection not found.' }, { status: 404 });
  }

  const groups = await duplicateGroupsForCollection(id, user.id);
  return Response.json(
    { groups: groups.slice(0, 50) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
