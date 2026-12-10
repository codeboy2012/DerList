import { getCurrentUser } from '@/lib/auth';
import { itemsToCsv } from '@/lib/backup/export';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/wishlists/:id/export/csv
 *
 * Download one collection as CSV. Scoped to the owner; a foreign collection is
 * reported as missing, exactly like the app pages.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { id } = await params;

  const wishlist = await prisma.wishlist.findFirst({
    where: { id, ownerId: user.id },
    select: { title: true },
  });

  if (!wishlist) {
    return Response.json({ error: 'Collection not found.' }, { status: 404 });
  }

  const items = await prisma.wishlistItem.findMany({
    where: { wishlistId: id, wishlist: { ownerId: user.id } },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: {
      title: true,
      description: true,
      url: true,
      image: true,
      brand: true,
      model: true,
      condition: true,
      availability: true,
      retailer: true,
      currentPrice: true,
      targetPrice: true,
      originalPrice: true,
      dealInfo: true,
      currency: true,
      priority: true,
      starPriority: true,
      quantity: true,
      decision: true,
      purchased: true,
      purchasePrice: true,
      purchaseRetailer: true,
      purchasedAt: true,
      returnBy: true,
      warrantyUntil: true,
      category: true,
      notes: true,
      productId: true,
      archived: true,
      position: true,
      wishlist: { select: { title: true } },
    },
  });

  const csv = itemsToCsv(items);
  const safeTitle =
    wishlist.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'collection';
  const filename = `derlist-${safeTitle}-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
