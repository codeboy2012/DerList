import { apiJson, authenticateApiRequest, unauthorizedResponse } from '@/lib/api/tokens';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/** GET /api/v1/me — the account that owns the bearer token. */
export async function GET(request: Request) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const [collections, items] = await Promise.all([
    prisma.wishlist.count({ where: { ownerId: user.id, archived: false } }),
    prisma.wishlistItem.count({
      where: { archived: false, wishlist: { ownerId: user.id } },
    }),
  ]);

  return apiJson({
    data: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      counts: { collections, items },
    },
  });
}
