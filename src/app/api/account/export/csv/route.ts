import { getCurrentUser } from '@/lib/auth';
import { itemsToCsv } from '@/lib/backup/export';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/account/export/csv
 *
 * Download every item in the signed-in account as CSV. Add ?wishlistId= to
 * export one collection. Archived items are included and marked, so the file
 * is a complete copy rather than only the active view.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const wishlistId = new URL(request.url).searchParams.get('wishlistId')?.trim();

  if (wishlistId) {
    const owned = await prisma.wishlist.findFirst({
      where: { id: wishlistId, ownerId: user.id },
      select: { id: true },
    });
    if (!owned) {
      return Response.json({ error: 'Collection not found.' }, { status: 404 });
    }
  }

  const items = await prisma.wishlistItem.findMany({
    where: wishlistId
      ? { wishlistId, wishlist: { ownerId: user.id } }
      : { wishlist: { ownerId: user.id } },
    orderBy: [{ wishlistId: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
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
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `derlist-${user.username}-${stamp}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
