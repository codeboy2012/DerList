'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function acceptWishlistInvitationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const invitationId = String(formData.get('invitationId') ?? '');
  if (!invitationId) return;

  const invitation = await prisma.wishlistInvitation.findFirst({
    where: { id: invitationId, invitedUserId: user.id },
    select: { id: true, wishlistId: true, role: true },
  });

  if (!invitation) return;

  await prisma.$transaction([
    prisma.wishlistMember.upsert({
      where: {
        wishlistId_userId: { wishlistId: invitation.wishlistId, userId: user.id },
      },
      create: {
        wishlistId: invitation.wishlistId,
        userId: user.id,
        role: invitation.role,
      },
      update: { role: invitation.role },
    }),
    prisma.wishlistInvitation.deleteMany({
      where: { id: invitation.id, invitedUserId: user.id },
    }),
  ]);

  revalidatePath('/wishlists');
  revalidatePath(`/wishlists/shared/${invitation.wishlistId}`);
  redirect(`/wishlists/shared/${invitation.wishlistId}`);
}

export async function declineWishlistInvitationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const invitationId = String(formData.get('invitationId') ?? '');
  if (!invitationId) return;

  await prisma.wishlistInvitation.deleteMany({
    where: { id: invitationId, invitedUserId: user.id },
  });

  revalidatePath('/wishlists');
}
