/**
 * Wishlist sharing.
 *
 * Inviting an account creates a pending invitation that only the invitee can
 * accept or decline. Accepting creates a membership, after which the wishlist
 * appears in the invitee's Shared tab and is readable (but not editable).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { redirectMock } = vi.hoisted(() => ({ redirectMock: vi.fn() }));

const session: { user: { id: string; role: 'USER' } | null } = { user: null };

vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    if (!session.user) throw new Error('requireUser called without a test session');
    return session.user;
  },
  getCurrentUser: async () => session.user,
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    redirectMock(url);
  },
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('next/link', () => ({
  default: ({ children }: { children?: unknown }) => children ?? null,
}));

const hasDatabase = Boolean(process.env.DATABASE_URL);

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe.skipIf(!hasDatabase)('wishlist sharing', () => {
  let prisma: typeof import('@/lib/prisma').prisma;
  let ownerActions: typeof import('@/app/(app)/wishlists/[id]/share/actions');
  let inviteeActions: typeof import('@/app/(app)/wishlists/invitation-actions');
  let sharing: typeof import('@/lib/wishlists/sharing');
  let sharedPage: typeof import('@/app/(app)/wishlists/shared/[id]/page');
  let wishlistsPage: typeof import('@/app/(app)/wishlists/page');

  let owner: { id: string; username: string; email: string };
  let invitee: { id: string; username: string; email: string };
  let outsider: { id: string; username: string; email: string };
  let wishlistId: string;

  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const asUser = (user: { id: string }) => {
    session.user = { id: user.id, role: 'USER' };
  };

  beforeAll(async () => {
    ({ prisma } = await import('@/lib/prisma'));
    ownerActions = await import('@/app/(app)/wishlists/[id]/share/actions');
    inviteeActions = await import('@/app/(app)/wishlists/invitation-actions');
    sharing = await import('@/lib/wishlists/sharing');
    sharedPage = await import('@/app/(app)/wishlists/shared/[id]/page');
    wishlistsPage = await import('@/app/(app)/wishlists/page');

    const createUser = (label: string) =>
      prisma.user.create({
        data: {
          email: `sharing-${label}-${suffix}@example.test`,
          username: `sharing-${label}-${suffix}`,
          displayName: `Sharing ${label}`,
          passwordHash: 'not-a-real-hash',
          role: 'USER',
        },
        select: { id: true, username: true, email: true },
      });

    owner = await createUser('owner');
    invitee = await createUser('invitee');
    outsider = await createUser('outsider');

    const wishlist = await prisma.wishlist.create({
      data: {
        ownerId: owner.id,
        title: 'Shared list',
        description: 'A list shared with a friend',
        slug: `shared-${suffix}`,
        visibility: 'PRIVATE',
      },
      select: { id: true },
    });
    wishlistId = wishlist.id;

    await prisma.wishlistItem.create({
      data: {
        wishlistId,
        title: 'Shared item',
        brand: 'Example',
        currentPrice: 42.5,
        currency: 'USD',
        notes: 'private notes',
        targetPrice: 30,
        position: 0,
      },
    });
    await prisma.wishlistItem.create({
      data: {
        wishlistId,
        title: 'Archived item',
        archived: true,
        position: 1,
      },
    });
  });

  beforeEach(async () => {
    await prisma.wishlistInvitation.deleteMany({ where: { wishlistId } });
    await prisma.wishlistMember.deleteMany({ where: { wishlistId } });
    redirectMock.mockClear();
    asUser(owner);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: { in: [owner.id, invitee.id, outsider.id] } } });
    await prisma.$disconnect();
  });

  const invite = (identifier = invitee.username) =>
    ownerActions.inviteToWishlistAction({ status: 'idle' }, formData({ wishlistId, identifier }));

  it('invites an existing account and shows the pending invitation to it', async () => {
    const result = await invite();

    expect(result.status).toBe('success');
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });
    expect(invitation.role).toBe('VIEWER');

    const pending = await sharing.getPendingWishlistInvitations(invitee.id);
    expect(pending).toHaveLength(1);
    expect(pending[0].wishlist.title).toBe('Shared list');
    expect(pending[0].invitedBy.username).toBe(owner.username);

    // A pending invitation grants no access yet.
    await expect(sharing.getSharedWishlistsForUser(invitee.id)).resolves.toHaveLength(0);
    await expect(sharing.getSharedWishlistForMember(wishlistId, invitee.id)).resolves.toBeNull();
  });

  it('matches usernames and emails case-insensitively', async () => {
    const result = await invite(invitee.email.toUpperCase());

    expect(result.status).toBe('success');
    await expect(
      prisma.wishlistInvitation.findFirst({ where: { wishlistId, invitedUserId: invitee.id } })
    ).resolves.not.toBeNull();
  });

  it('rejects unknown accounts, self-invites, duplicates and non-owners', async () => {
    const unknown = await invite('no-such-account');
    expect(unknown.status).toBe('error');
    expect(unknown.message).toContain('No account matches');

    const self = await invite(owner.username);
    expect(self.status).toBe('error');
    expect(self.message).toContain('cannot invite yourself');

    expect((await invite()).status).toBe('success');
    const duplicate = await invite(invitee.email);
    expect(duplicate.status).toBe('error');
    expect(duplicate.message).toContain('pending invitation');

    asUser(outsider);
    const foreign = await invite();
    expect(foreign.status).toBe('error');
    expect(foreign.message).toBe('Wishlist not found.');
  });

  it('rejects invitations for archived wishlists', async () => {
    await prisma.wishlist.update({ where: { id: wishlistId }, data: { archived: true } });
    const result = await invite();
    await prisma.wishlist.update({ where: { id: wishlistId }, data: { archived: false } });

    expect(result.status).toBe('error');
    expect(result.message).toContain('Unarchive');
  });

  it('shows pending invitations and accepted lists in the Shared tab', async () => {
    await invite();
    asUser(invitee);

    const pendingHtml = renderToStaticMarkup(
      await wishlistsPage.default({ searchParams: Promise.resolve({ filter: 'shared' }) })
    );
    expect(pendingHtml).toContain('Invitations');
    expect(pendingHtml).toContain('Shared list');
    expect(pendingHtml).toContain('Accept');
    expect(pendingHtml).toContain('Decline');

    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });
    await inviteeActions.acceptWishlistInvitationAction(formData({ invitationId: invitation.id }));

    const sharedHtml = renderToStaticMarkup(
      await wishlistsPage.default({ searchParams: Promise.resolve({ filter: 'shared' }) })
    );
    expect(sharedHtml).toContain('Shared with me');
    expect(sharedHtml).toContain('Shared by');
    expect(sharedHtml).toContain('View only');
    expect(sharedHtml).toContain('Shared list');
  });

  it('accepts an invitation into the Shared tab and redirects to the shared view', async () => {
    await invite();
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });

    asUser(invitee);
    await inviteeActions.acceptWishlistInvitationAction(formData({ invitationId: invitation.id }));

    expect(redirectMock).toHaveBeenCalledWith(`/wishlists/shared/${wishlistId}`);
    await expect(
      prisma.wishlistInvitation.findUnique({ where: { id: invitation.id } })
    ).resolves.toBeNull();

    const membership = await prisma.wishlistMember.findUniqueOrThrow({
      where: { wishlistId_userId: { wishlistId, userId: invitee.id } },
    });
    expect(membership.role).toBe('VIEWER');

    const shared = await sharing.getSharedWishlistsForUser(invitee.id);
    expect(shared).toHaveLength(1);
    expect(shared[0].wishlist.title).toBe('Shared list');
    expect(shared[0].wishlist._count.items).toBe(1);
    await expect(sharing.getPendingWishlistInvitations(invitee.id)).resolves.toHaveLength(0);
  });

  it('declines an invitation without granting access', async () => {
    await invite();
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });

    asUser(invitee);
    await inviteeActions.declineWishlistInvitationAction(formData({ invitationId: invitation.id }));

    await expect(
      prisma.wishlistInvitation.findUnique({ where: { id: invitation.id } })
    ).resolves.toBeNull();
    await expect(
      prisma.wishlistMember.findUnique({
        where: { wishlistId_userId: { wishlistId, userId: invitee.id } },
      })
    ).resolves.toBeNull();
  });

  it("does not let another account accept or decline someone else's invitation", async () => {
    await invite();
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });

    asUser(outsider);
    await inviteeActions.acceptWishlistInvitationAction(formData({ invitationId: invitation.id }));
    await inviteeActions.declineWishlistInvitationAction(formData({ invitationId: invitation.id }));

    await expect(
      prisma.wishlistInvitation.findUnique({ where: { id: invitation.id } })
    ).resolves.not.toBeNull();
    await expect(
      prisma.wishlistMember.findUnique({
        where: { wishlistId_userId: { wishlistId, userId: outsider.id } },
      })
    ).resolves.toBeNull();
  });

  it('renders a shared list read-only for its member without private fields', async () => {
    await invite();
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });
    asUser(invitee);
    await inviteeActions.acceptWishlistInvitationAction(formData({ invitationId: invitation.id }));

    const element = await sharedPage.default({
      params: Promise.resolve({ id: wishlistId }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Shared list');
    expect(html).toContain('Shared item');
    expect(html).toContain('View only');
    expect(html).toContain(owner.username);
    expect(html).not.toContain('Archived item');
    expect(html).not.toContain('private notes');
    expect(html).not.toContain('30.00');
    expect(html).not.toContain('<form');
    expect(html).not.toContain('<button');
  });

  it('hides the shared view from non-members', async () => {
    await invite();
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });
    asUser(invitee);
    await inviteeActions.acceptWishlistInvitationAction(formData({ invitationId: invitation.id }));

    asUser(outsider);
    await expect(
      sharedPage.default({ params: Promise.resolve({ id: wishlistId }) })
    ).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('lets only the owner revoke a pending invitation', async () => {
    await invite();
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });

    asUser(outsider);
    await ownerActions.revokeWishlistInvitationAction(formData({ invitationId: invitation.id }));
    await expect(
      prisma.wishlistInvitation.findUnique({ where: { id: invitation.id } })
    ).resolves.not.toBeNull();

    asUser(owner);
    await ownerActions.revokeWishlistInvitationAction(formData({ invitationId: invitation.id }));
    await expect(
      prisma.wishlistInvitation.findUnique({ where: { id: invitation.id } })
    ).resolves.toBeNull();
  });

  it('lets only the owner remove an accepted member', async () => {
    await invite();
    const invitation = await prisma.wishlistInvitation.findFirstOrThrow({
      where: { wishlistId, invitedUserId: invitee.id },
    });
    asUser(invitee);
    await inviteeActions.acceptWishlistInvitationAction(formData({ invitationId: invitation.id }));
    const membership = await prisma.wishlistMember.findFirstOrThrow({
      where: { wishlistId, userId: invitee.id },
    });

    asUser(outsider);
    await ownerActions.removeWishlistMemberAction(formData({ memberId: membership.id }));
    await expect(
      prisma.wishlistMember.findUnique({ where: { id: membership.id } })
    ).resolves.not.toBeNull();

    asUser(owner);
    await ownerActions.removeWishlistMemberAction(formData({ memberId: membership.id }));
    await expect(
      prisma.wishlistMember.findUnique({ where: { id: membership.id } })
    ).resolves.toBeNull();
    await expect(sharing.getSharedWishlistsForUser(invitee.id)).resolves.toHaveLength(0);
  });
});
