'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function removeAlertAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const alert = await prisma.productAlert.findFirst({
    where: { id, userId: user.id },
    select: { productId: true },
  });
  if (!alert) return;

  await prisma.productAlert.deleteMany({ where: { id, userId: user.id } });

  revalidatePath('/settings/alerts');
  revalidatePath(`/products/${alert.productId}`);
}
