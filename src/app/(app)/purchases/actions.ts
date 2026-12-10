'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { ActionState } from '../../(auth)/actions';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Parse a native date input into a stable noon-UTC Date. */
function optionalDate(value: FormDataEntryValue | null): Date | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!DATE_ONLY.test(raw)) return null;
  const parsed = new Date(`${raw}T12:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function optionalNumber(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

function optionalText(value: FormDataEntryValue | null, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

/**
 * Save the real-world details of a purchased item.
 *
 * The item must be purchased, not archived, and belong to a collection owned
 * by the caller. The purchase state itself is not changed here.
 */
export async function updatePurchaseDetailsAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const itemId = String(formData.get('itemId') ?? '');

  const item = await prisma.wishlistItem.findFirst({
    where: {
      id: itemId,
      purchased: true,
      archived: false,
      wishlist: { ownerId: user.id },
    },
    select: { id: true, wishlistId: true },
  });

  if (!item) {
    return { success: false, error: 'Purchase not found.' };
  }

  const purchasePrice = optionalNumber(formData.get('purchasePrice'));
  if (purchasePrice != null && purchasePrice > 99_999_999.99) {
    return { success: false, error: 'The price is too large.' };
  }

  const purchasedAt = optionalDate(formData.get('purchasedAt'));

  await prisma.wishlistItem.update({
    where: { id: item.id },
    data: {
      purchasePrice,
      purchaseRetailer: optionalText(formData.get('purchaseRetailer'), 120),
      purchasedAt,
      returnBy: optionalDate(formData.get('returnBy')),
      warrantyUntil: optionalDate(formData.get('warrantyUntil')),
    },
  });

  revalidatePath('/purchases');
  revalidatePath(`/wishlists/${item.wishlistId}`);
  revalidatePath('/dashboard');
  return { success: true };
}
