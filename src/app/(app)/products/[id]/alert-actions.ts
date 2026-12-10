'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/**
 * Save, pause or remove the signed-in user's alert for a product.
 *
 * The product must be on one of the user's collections. The alert itself is
 * per user and product, not per collection copy.
 */
export async function saveProductAlertAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const productId = String(formData.get('productId') ?? '');
  if (!productId) return;

  const tracked = await prisma.wishlistItem.findFirst({
    where: { productId, wishlist: { ownerId: user.id } },
    select: { id: true },
  });
  if (!tracked) return;

  const intent = String(formData.get('intent') ?? 'save');

  if (intent === 'remove') {
    await prisma.productAlert.deleteMany({ where: { userId: user.id, productId } });
  } else {
    const rawTarget = String(formData.get('targetPrice') ?? '').trim();
    const parsedTarget = rawTarget === '' ? null : Number.parseFloat(rawTarget);
    const targetPrice =
      parsedTarget != null && Number.isFinite(parsedTarget) && parsedTarget >= 0
        ? Math.round(parsedTarget * 100) / 100
        : null;

    const trackPrice = formData.get('trackPrice') === 'on';
    const trackStock = formData.get('trackStock') === 'on';
    const active = formData.get('active') === 'on';

    await prisma.productAlert.upsert({
      where: { userId_productId: { userId: user.id, productId } },
      create: { userId: user.id, productId, targetPrice, trackPrice, trackStock, active },
      update: { targetPrice, trackPrice, trackStock, active },
    });
  }

  revalidatePath(`/products/${productId}`);
  revalidatePath('/settings/alerts');
}
