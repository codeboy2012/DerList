/**
 * POST /api/wishlists/add-item
 *
 * Add a product to a wishlist from a lookup result, URL import, or manual
 * entry. Extended product data (sellers, gallery, specs, price history) is
 * stored in the item's metadata column.
 */

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { findExistingDuplicate } from '@/lib/duplicates';
import { applyImagePreferences } from '@/lib/images/processing';
import { prisma } from '@/lib/prisma';
import { dispatchWebhookEvent } from '@/lib/webhooks';

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }

  // Parse body — supports both JSON and FormData
  let body: Record<string, unknown>;
  const contentType = request.headers.get('content-type') || '';

  try {
    if (contentType.includes('application/json')) {
      body = await request.json();
    } else {
      // FormData (from ProductEditor and UniversalInput batch add)
      const formData = await request.formData();
      body = {};
      for (const [key, value] of formData.entries()) {
        body[key] = value;
      }
    }
  } catch {
    return Response.json({ success: false, error: 'Invalid request body.' }, { status: 400 });
  }

  const wishlistId = body.wishlistId as string;
  if (!wishlistId) {
    return Response.json({ success: false, error: 'wishlistId is required.' }, { status: 400 });
  }

  // Verify ownership
  const wishlist = await prisma.wishlist.findUnique({
    where: { id: wishlistId },
    select: { ownerId: true },
  });

  if (!wishlist || wishlist.ownerId !== user.id) {
    return Response.json({ success: false, error: 'Wishlist not found.' }, { status: 404 });
  }

  const title = body.title as string;
  if (!title || title.trim().length === 0) {
    return Response.json({ success: false, error: 'Title is required.' }, { status: 400 });
  }

  const productId =
    typeof body.productId === 'string' && body.productId.trim() ? body.productId.trim() : undefined;
  const allowDuplicate =
    body.allowDuplicate === true || body.allowDuplicate === 'true' || body.allowDuplicate === 'on';
  const starPriority = Math.max(1, Math.min(4, Number(body.starPriority) || 1));
  const suppliedUrl = typeof body.url === 'string' ? body.url : null;

  // A product id from the client must belong to a product the user already
  // tracks. Otherwise a crafted request could attach a foreign product row and
  // then read it through the product page and the v1 API.
  if (productId) {
    const tracked = await prisma.product.findFirst({
      where: {
        id: productId,
        wishlistItems: { some: { wishlist: { ownerId: user.id } } },
      },
      select: { id: true },
    });
    if (!tracked) {
      return Response.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }
  }

  // The same product record cannot be added twice to one collection.
  if (productId && !allowDuplicate) {
    const existing = await prisma.wishlistItem.findFirst({
      where: { wishlistId, productId, archived: false },
      select: { id: true, title: true },
    });
    if (existing) {
      return Response.json(
        {
          success: false,
          error: `"${existing.title}" is already in this wishlist.`,
          duplicate: { id: existing.id, title: existing.title },
          canMerge: true,
          canForce: true,
        },
        { status: 409 }
      );
    }
  }

  // A separate product record can still describe the same product. Compare
  // the cleaned URL, then a specific title, against the active items.
  const existingItems = await prisma.wishlistItem.findMany({
    where: { wishlistId, archived: false },
    orderBy: { position: 'asc' },
    take: 2000,
    select: { id: true, title: true, url: true },
  });
  const duplicate = findExistingDuplicate(existingItems, {
    title: title.trim(),
    url: suppliedUrl,
  });
  if (duplicate && !allowDuplicate) {
    return Response.json(
      {
        success: false,
        error: `"${duplicate.title}" already looks like it is in this collection.`,
        duplicate: { id: duplicate.id, title: duplicate.title },
        canMerge: true,
        canForce: true,
      },
      { status: 409 }
    );
  }

  // Get next position
  const lastItem = await prisma.wishlistItem.findFirst({
    where: { wishlistId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  const position = (lastItem?.position ?? -1) + 1;

  // Apply the account's product-image preferences to the primary image.
  const preparedImages = await applyImagePreferences({
    userId: user.id,
    image: (body.image as string) || null,
  });

  // Extended data is optional and must be a JSON object when supplied.
  let metadata: string | null = null;
  if (typeof body.metadata === 'string' && body.metadata.trim()) {
    try {
      const parsed = JSON.parse(body.metadata) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        metadata = JSON.stringify(parsed);
      }
    } catch {
      metadata = null;
    }
  }

  // Create the wishlist item
  const created = await prisma.wishlistItem.create({
    data: {
      wishlistId,
      productId: productId || null,
      title: title.trim(),
      description: (body.description as string) || null,
      url: (body.url as string) || null,
      image: preparedImages.image,
      brand: (body.brand as string) || null,
      retailer: (body.retailer as string) || null,
      currentPrice: body.currentPrice != null ? Number(body.currentPrice) : null,
      originalPrice: body.originalPrice != null ? Number(body.originalPrice) : null,
      dealInfo: (body.dealInfo as string) || null,
      currency: (body.currency as string) || 'USD',
      category: (body.category as string) || null,
      notes: (body.notes as string) || null,
      metadata,
      starPriority,
      position,
    },
    select: { id: true, title: true },
  });

  revalidatePath(`/wishlists/${wishlistId}`);
  revalidatePath('/dashboard');

  void dispatchWebhookEvent(user.id, 'item.created', {
    itemId: created.id,
    wishlistId,
    title: created.title,
    url: (body.url as string) || null,
  });

  return Response.json({ success: true, itemId: created.id });
}
