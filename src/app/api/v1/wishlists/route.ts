import { apiJson, authenticateApiRequest, unauthorizedResponse } from '@/lib/api/tokens';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/** GET /api/v1/wishlists — the signed-in account's collections. */
export async function GET(request: Request) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const collections = await prisma.wishlist.findMany({
    where: { ownerId: user.id },
    orderBy: [{ archived: 'asc' }, { sortOrder: 'asc' }, { updatedAt: 'desc' }],
    select: {
      id: true,
      title: true,
      description: true,
      slug: true,
      visibility: true,
      icon: true,
      color: true,
      archived: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { items: true } },
    },
  });

  return apiJson({
    data: collections.map(({ _count, ...collection }) => ({
      ...collection,
      itemCount: _count.items,
    })),
  });
}
