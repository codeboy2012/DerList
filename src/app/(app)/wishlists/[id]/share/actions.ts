'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import type { InviteState } from './types';

const inviteSchema = z.object({
  wishlistId: z.string().min(1),
  identifier: z
    .string()
    .trim()
    .min(1, 'Enter a username or email.')
    .max(320, 'That username or email is too long.'),
});

function revalidateSharing(wishlistId: string) {
  revalidatePath('/wishlists');
  revalidatePath(`/wishlists/${wishlistId}/share`);
}

export async function inviteToWishlistAction(
  _prevState: InviteState,
  formData: FormData
): Promise<InviteState> {
  const user = await requireUser();
  const parsed = inviteSchema.safeParse({
    wishlistId: formData.get('wishlistId'),
    identifier: formData.get('identifier'),
  });

  if (!parsed.success) {
    return { status: 'error', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { wishlistId, identifier } = parsed.data;

  const wishlist = await prisma.wishlist.findUnique({
    where: { id: wishlistId },
    select: { id: true, ownerId: true, archived: true },
  });

  if (!wishlist || wishlist.ownerId !== user.id) {
    return { status: 'error', message: 'Wishlist not found.' };
  }

  if (wishlist.archived) {
    return { status: 'error', message: 'Unarchive this wishlist before sharing it.' };
  }

  const target = await prisma.user.findFirst({
    where: {
      disabled: false,
      OR: [
        { username: { equals: identifier, mode: 'insensitive' } },
        { email: { equals: identifier, mode: 'insensitive' } },
      ],
    },
    select: { id: true, username: true, displayName: true },
  });

  if (!target) {
    return { status: 'error', message: 'No account matches that username or email.' };
  }

  if (target.id === user.id) {
    return { status: 'error', message: 'You cannot invite yourself.' };
  }

  const existingMember = await prisma.wishlistMember.findUnique({
    where: { wishlistId_userId: { wishlistId, userId: target.id } },
    select: { id: true },
  });

  if (existingMember) {
    return {
      status: 'error',
      message: `${target.displayName} already has access to this wishlist.`,
    };
  }

  const existingInvitation = await prisma.wishlistInvitation.findUnique({
    where: { wishlistId_invitedUserId: { wishlistId, invitedUserId: target.id } },
    select: { id: true },
  });

  if (existingInvitation) {
    return {
      status: 'error',
      message: `${target.displayName} already has a pending invitation.`,
    };
  }

  try {
    await prisma.wishlistInvitation.create({
      data: {
        wishlistId,
        invitedById: user.id,
        invitedUserId: target.id,
        role: 'VIEWER',
      },
    });
  } catch {
    return {
      status: 'error',
      message: `${target.displayName} already has a pending invitation.`,
    };
  }

  revalidateSharing(wishlistId);

  return {
    status: 'success',
    message: `Invitation sent to ${target.displayName} (@${target.username}).`,
  };
}

export async function revokeWishlistInvitationAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const invitationId = String(formData.get('invitationId') ?? '');
  if (!invitationId) return;

  const invitation = await prisma.wishlistInvitation.findFirst({
    where: { id: invitationId, wishlist: { ownerId: user.id } },
    select: { id: true, wishlistId: true },
  });

  if (!invitation) return;

  await prisma.wishlistInvitation.delete({ where: { id: invitation.id } });
  revalidateSharing(invitation.wishlistId);
}

export async function approveWishlistAccessRequestAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const requestId = String(formData.get('requestId') ?? '');
  if (!requestId) return;

  const request = await prisma.wishlistAccessRequest.findFirst({
    where: { id: requestId, wishlist: { ownerId: user.id, archived: false } },
    select: {
      id: true,
      wishlistId: true,
      userId: true,
      wishlist: { select: { slug: true, owner: { select: { username: true } } } },
    },
  });

  if (!request) return;

  await prisma.$transaction([
    prisma.wishlistMember.upsert({
      where: {
        wishlistId_userId: { wishlistId: request.wishlistId, userId: request.userId },
      },
      create: {
        wishlistId: request.wishlistId,
        userId: request.userId,
        role: 'VIEWER',
      },
      update: {},
    }),
    prisma.wishlistAccessRequest.deleteMany({ where: { id: request.id } }),
  ]);

  revalidateSharing(request.wishlistId);
  revalidatePath(`/${request.wishlist.owner.username}/${request.wishlist.slug}`);
}

export async function declineWishlistAccessRequestAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const requestId = String(formData.get('requestId') ?? '');
  if (!requestId) return;

  const request = await prisma.wishlistAccessRequest.findFirst({
    where: { id: requestId, wishlist: { ownerId: user.id } },
    select: { id: true, wishlistId: true },
  });

  if (!request) return;

  await prisma.wishlistAccessRequest.deleteMany({ where: { id: request.id } });
  revalidateSharing(request.wishlistId);
}

export async function removeWishlistMemberAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const memberId = String(formData.get('memberId') ?? '');
  if (!memberId) return;

  const member = await prisma.wishlistMember.findFirst({
    where: { id: memberId, wishlist: { ownerId: user.id } },
    select: { id: true, wishlistId: true },
  });

  if (!member) return;

  await prisma.wishlistMember.delete({ where: { id: member.id } });
  revalidateSharing(member.wishlistId);
}
