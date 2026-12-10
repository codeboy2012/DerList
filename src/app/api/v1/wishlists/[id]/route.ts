import { apiJson, authenticateApiRequest, unauthorizedResponse } from '@/lib/api/tokens';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

interface RouteProps {
  params: Promise<{ id: string }>;
}

function readInt(value: string | null, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** GET /api/v1/wishlists/:id — one collection and a page of its items. */
export async function GET(request: Request, { params }: RouteProps) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const { id } = await params;
  const url = new URL(request.url);
  const limit = readInt(url.searchParams.get('limit'), 100, 1, 200);
  const offset = readInt(url.searchParams.get('offset'), 0, 0, 100_000);

  const wishlist = await prisma.wishlist.findFirst({
    where: { id, ownerId: user.id },
    select: {
      id: true,
      title: true,
      description: true,
      slug: true,
      visibility: true,
      icon: true,
      color: true,
      archived: true,
      notice: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { items: true } },
      items: {
        orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
        skip: offset,
        take: limit,
        select: {
          id: true,
          title: true,
          description: true,
          url: true,
          image: true,
          brand: true,
          model: true,
          condition: true,
          retailer: true,
          currentPrice: true,
          targetPrice: true,
          originalPrice: true,
          currency: true,
          priority: true,
          starPriority: true,
          quantity: true,
          purchased: true,
          purchasedAt: true,
          purchasePrice: true,
          purchaseRetailer: true,
          returnBy: true,
          warrantyUntil: true,
          decision: true,
          decisionNote: true,
          decidedAt: true,
          archived: true,
          notes: true,
          category: true,
          productId: true,
          position: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!wishlist) {
    return apiJson({ error: 'Collection not found.' }, 404);
  }

  const { _count, ...collection } = wishlist;

  return apiJson({
    data: collection,
    pagination: {
      total: _count.items,
      limit,
      offset,
      hasMore: offset + collection.items.length < _count.items,
    },
  });
}
