'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { ActionState } from '../../../(auth)/actions';

export async function saveImageSettingsAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();

  await prisma.user.update({
    where: { id: user.id },
    data: {
      autoRemoveBackground: formData.get('autoRemoveBackground') === 'true',
      mainImageOnly: formData.get('mainImageOnly') === 'true',
    },
  });

  revalidatePath('/settings/images');
  return { success: true };
}
