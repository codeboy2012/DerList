'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/**
 * Ask a wishlist owner for access from its public page. The list stays visible
 * without an account; signing in only identifies who is asking. The owner
 * approves or declines from the Share page.
 */
export async function requestWishlistAccessAction(formData: FormData): Promise<void> {
  const wishlistId = String(formData.get('wishlistId') ?? '').trim();
  if (!wishlistId) redirect('/');

  // Resolve the public list first so the login redirect and the return path are
  // both derived from stored data, never from a client-supplied URL.
  const wishlist = await prisma.wishlist.findFirst({
    where: { id: wishlistId, visibility: 'PUBLIC', archived: false },
    select: {
      id: true,
      ownerId: true,
      slug: true,
      owner: { select: { username: true } },
    },
  });

  if (!wishlist) redirect('/');

  const publicPath = `/${encodeURIComponent(wishlist.owner.username)}/${encodeURIComponent(
    wishlist.slug
  )}`;

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?redirect=${encodeURIComponent(publicPath)}`);
  }

  if (user.id === wishlist.ownerId) {
    redirect(publicPath);
  }

  const existingMember = await prisma.wishlistMember.findUnique({
    where: { wishlistId_userId: { wishlistId: wishlist.id, userId: user.id } },
    select: { id: true },
  });

  if (existingMember) {
    redirect(`/wishlists/shared/${wishlist.id}`);
  }

  // Upsert keeps a repeated request idempotent and tolerates two tabs racing.
  await prisma.wishlistAccessRequest.upsert({
    where: { wishlistId_userId: { wishlistId: wishlist.id, userId: user.id } },
    create: { wishlistId: wishlist.id, userId: user.id },
    update: {},
  });

  revalidatePath(publicPath);
  revalidatePath(`/wishlists/${wishlist.id}/share`);

  redirect(`${publicPath}?requested=1`);
}
