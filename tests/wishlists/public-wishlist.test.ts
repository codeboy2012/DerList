/**
 * Public wishlist access.
 *
 * A PUBLIC collection is readable by anonymous visitors and renders no editing
 * controls. PRIVATE, UNLISTED, archived and foreign-slug lookups must be
 * indistinguishable from a missing list, and the public query must never select
 * private item fields.
 */
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const session: { user: { id: string; role: 'USER' } | null } = { user: null };

vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    if (!session.user) throw new Error('requireUser called without a test session');
    return session.user;
  },
  getCurrentUser: async () => session.user,
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
// Render links as anchors so tests can assert hrefs without an app-router
// context in a plain Node test.
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ href, children }: { href?: string; children?: ReactNode }) =>
      createElement('a', { href }, children),
  };
});

const hasDatabase = Boolean(process.env.DATABASE_URL);

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe.skipIf(!hasDatabase)('public wishlist visibility', () => {
  let prisma: typeof import('@/lib/prisma').prisma;
  let publicPage: typeof import('@/app/[username]/[wishlist]/page');
  let itemPage: typeof import('@/app/[username]/[wishlist]/[item]/page');
  let actions: typeof import('@/app/(app)/wishlists/actions');
  let publicActions: typeof import('@/app/[username]/[wishlist]/actions');
  let shareActions: typeof import('@/app/(app)/wishlists/[id]/share/actions');
  let getPublicWishlist: typeof import('@/lib/wishlists/public').getPublicWishlist;
  let getPublicViewerAccess: typeof import('@/lib/wishlists/public').getPublicViewerAccess;
  let hasPublicWishlist: typeof import('@/lib/wishlists/public').hasPublicWishlist;
  let getPublicWishlistItem: typeof import('@/lib/wishlists/public').getPublicWishlistItem;
  let hasPublicWishlistItem: typeof import('@/lib/wishlists/public').hasPublicWishlistItem;

  let userA: { id: string; username: string };
  let userB: { id: string; username: string };
  let publicSlug: string;
  let privateSlug: string;
  let archivedSlug: string;
  let unlistedSlug: string;
  let publicWishlistId: string;
  let publicItemId: string;
  let privateItemId: string;
  let archivedItemId: string;

  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  beforeAll(async () => {
    ({ prisma } = await import('@/lib/prisma'));
    publicPage = await import('@/app/[username]/[wishlist]/page');
    itemPage = await import('@/app/[username]/[wishlist]/[item]/page');
    actions = await import('@/app/(app)/wishlists/actions');
    publicActions = await import('@/app/[username]/[wishlist]/actions');
    shareActions = await import('@/app/(app)/wishlists/[id]/share/actions');
    ({
      getPublicWishlist,
      getPublicViewerAccess,
      hasPublicWishlist,
      getPublicWishlistItem,
      hasPublicWishlistItem,
    } = await import('@/lib/wishlists/public'));

    userA = await prisma.user.create({
      data: {
        email: `public-a-${suffix}@example.test`,
        username: `public-a-${suffix}`,
        displayName: 'Public A',
        passwordHash: 'not-a-real-hash',
        role: 'USER',
      },
      select: { id: true, username: true },
    });
    userB = await prisma.user.create({
      data: {
        email: `public-b-${suffix}@example.test`,
        username: `public-b-${suffix}`,
        displayName: 'Public B',
        passwordHash: 'not-a-real-hash',
        role: 'USER',
      },
      select: { id: true, username: true },
    });
  });

  beforeEach(async () => {
    const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    publicSlug = `public-${stamp}`;
    privateSlug = `private-${stamp}`;
    archivedSlug = `archived-${stamp}`;
    unlistedSlug = `unlisted-${stamp}`;

    const publicWishlist = await prisma.wishlist.create({
      data: {
        ownerId: userA.id,
        title: 'Public list title',
        description: 'Things I am saving for',
        slug: publicSlug,
        visibility: 'PUBLIC',
      },
      select: { id: true },
    });
    publicWishlistId = publicWishlist.id;
    const publicItem = await prisma.wishlistItem.create({
      data: {
        wishlistId: publicWishlist.id,
        title: 'Public item',
        description: 'A public product description',
        brand: 'Example',
        model: 'Model 1',
        retailer: 'Example Store',
        image: '/uploads/public-item.png',
        currentPrice: 42.5,
        originalPrice: 50,
        currency: 'USD',
        notes: 'private notes',
        targetPrice: 30,
        purchased: false,
        position: 0,
      },
      select: { id: true },
    });
    publicItemId = publicItem.id;

    const archivedItem = await prisma.wishlistItem.create({
      data: { wishlistId: publicWishlist.id, title: 'Archived item', archived: true },
      select: { id: true },
    });
    archivedItemId = archivedItem.id;

    const privateWishlist = await prisma.wishlist.create({
      data: { ownerId: userA.id, title: 'Private list', slug: privateSlug, visibility: 'PRIVATE' },
      select: { id: true },
    });
    const privateItem = await prisma.wishlistItem.create({
      data: { wishlistId: privateWishlist.id, title: 'Private item' },
      select: { id: true },
    });
    privateItemId = privateItem.id;
    await prisma.wishlist.create({
      data: {
        ownerId: userA.id,
        title: 'Archived public list',
        slug: archivedSlug,
        visibility: 'PUBLIC',
        archived: true,
      },
    });
    await prisma.wishlist.create({
      data: {
        ownerId: userA.id,
        title: 'Unlisted list',
        slug: unlistedSlug,
        visibility: 'UNLISTED',
      },
    });

    session.user = { id: userA.id, role: 'USER' };
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } });
    await prisma.$disconnect();
  });

  it('renders a public list for anonymous visitors without any editing controls', async () => {
    session.user = null;
    const element = await publicPage.default({
      params: Promise.resolve({ username: userA.username, wishlist: publicSlug }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Public list title');
    expect(html).toContain('Things I am saving for');
    expect(html).toContain('Public item');
    expect(html).toContain('/uploads/public-item.png');
    expect(html).toContain(`/${userA.username}/${publicSlug}/${publicItemId}`);
    expect(html).not.toContain('Archived item');
    expect(html).toContain('Read-only for visitors');
    // Anonymous visitors get a sign-in prompt to request access, never editing
    // controls or links into the authenticated editor.
    expect(html).toContain('/login?redirect=');
    expect(html).not.toContain('<form');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('/wishlists/');
    // Private item fields never reach the page.
    expect(html).not.toContain('private notes');
    expect(html).not.toContain('30.00');
  });

  it('lets a signed-in visitor request access and the owner approve it', async () => {
    session.user = { id: userB.id, role: 'USER' };

    // The action redirects after writing, so the throw is the expected redirect.
    await expect(
      publicActions.requestWishlistAccessAction(formData({ wishlistId: publicWishlistId }))
    ).rejects.toThrow();

    const request = await prisma.wishlistAccessRequest.findUnique({
      where: { wishlistId_userId: { wishlistId: publicWishlistId, userId: userB.id } },
    });
    expect(request).not.toBeNull();
    await expect(getPublicViewerAccess(publicWishlistId, userA.id, userB.id)).resolves.toBe(
      'pending'
    );

    session.user = { id: userA.id, role: 'USER' };
    await shareActions.approveWishlistAccessRequestAction(formData({ requestId: request!.id }));

    const member = await prisma.wishlistMember.findUnique({
      where: { wishlistId_userId: { wishlistId: publicWishlistId, userId: userB.id } },
    });
    expect(member?.role).toBe('VIEWER');
    await expect(
      prisma.wishlistAccessRequest.findUnique({ where: { id: request!.id } })
    ).resolves.toBeNull();
    await expect(getPublicViewerAccess(publicWishlistId, userA.id, userB.id)).resolves.toBe(
      'member'
    );
  });

  it('does not create access requests for private lists', async () => {
    const privateWishlist = await prisma.wishlist.findFirstOrThrow({
      where: { ownerId: userA.id, slug: privateSlug },
    });
    session.user = { id: userB.id, role: 'USER' };

    await expect(
      publicActions.requestWishlistAccessAction(formData({ wishlistId: privateWishlist.id }))
    ).rejects.toThrow();

    await expect(
      prisma.wishlistAccessRequest.findUnique({
        where: { wishlistId_userId: { wishlistId: privateWishlist.id, userId: userB.id } },
      })
    ).resolves.toBeNull();
  });

  it('resolves a public list by id and keeps its name URL canonical', async () => {
    const element = await publicPage.default({
      params: Promise.resolve({ username: userA.username, wishlist: publicWishlistId }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('Public list title');

    const metadata = await publicPage.generateMetadata({
      params: Promise.resolve({ username: userA.username, wishlist: publicWishlistId }),
    });
    expect(metadata.alternates?.canonical).toBe(`/${userA.username}/${publicSlug}`);
  });

  it('does not resolve private or archived lists by id', async () => {
    const [privateWishlist, archivedWishlist] = await Promise.all([
      prisma.wishlist.findFirstOrThrow({ where: { ownerId: userA.id, slug: privateSlug } }),
      prisma.wishlist.findFirstOrThrow({ where: { ownerId: userA.id, slug: archivedSlug } }),
    ]);

    await expect(getPublicWishlist(userA.username, privateWishlist.id)).resolves.toBeNull();
    await expect(getPublicWishlist(userA.username, archivedWishlist.id)).resolves.toBeNull();
  });

  it('treats private, unlisted and archived lists as missing', async () => {
    for (const slug of [privateSlug, unlistedSlug, archivedSlug]) {
      await expect(
        publicPage.default({
          params: Promise.resolve({ username: userA.username, wishlist: slug }),
        })
      ).rejects.toThrow();
    }
  });

  it("does not resolve a public slug under another account's username", async () => {
    await expect(getPublicWishlist(userB.username, publicSlug)).resolves.toBeNull();
  });

  it('identifies only public, active lists for the proxy check', async () => {
    await expect(hasPublicWishlist(userA.username, publicSlug)).resolves.toBe(true);
    await expect(hasPublicWishlist(userA.username, publicWishlistId)).resolves.toBe(true);
    await expect(hasPublicWishlist(userA.username, privateSlug)).resolves.toBe(false);
    await expect(hasPublicWishlist(userA.username, archivedSlug)).resolves.toBe(false);
    await expect(hasPublicWishlist(userA.username, unlistedSlug)).resolves.toBe(false);
    await expect(hasPublicWishlist('no-such-user', publicSlug)).resolves.toBe(false);
  });

  it('only selects public-safe item fields', async () => {
    const wishlist = await getPublicWishlist(userA.username, publicSlug);

    expect(wishlist).not.toBeNull();
    expect(wishlist!.owner).not.toHaveProperty('email');
    expect(wishlist!.items).toHaveLength(1);
    const item = wishlist!.items[0];
    expect(item.title).toBe('Public item');
    expect(item).not.toHaveProperty('notes');
    expect(item).not.toHaveProperty('targetPrice');
    expect(item).not.toHaveProperty('purchased');
    expect(item).not.toHaveProperty('metadata');
  });

  it('renders a read-only product page for an item inside its public list', async () => {
    const element = await itemPage.default({
      params: Promise.resolve({
        username: userA.username,
        wishlist: publicSlug,
        item: publicItemId,
      }),
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('Public item');
    expect(html).toContain('Public list title');
    expect(html).toContain('A public product description');
    expect(html).toContain('Example Store');
    expect(html).toContain('42.50 USD');
    expect(html).toContain('50.00 USD');
    expect(html).toContain('/uploads/public-item.png');
    expect(html).toContain(`/${userA.username}/${publicSlug}`);
    // No editing controls and no private fields.
    expect(html).not.toContain('<form');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('private notes');
    expect(html).not.toContain('30.00');
    expect(html).not.toContain('/wishlists/');
  });

  it('gives each product page its own canonical URL', async () => {
    const metadata = await itemPage.generateMetadata({
      params: Promise.resolve({
        username: userA.username,
        wishlist: publicWishlistId,
        item: publicItemId,
      }),
    });

    expect(String(metadata.title)).toContain('Public item');
    expect(metadata.alternates?.canonical).toBe(`/${userA.username}/${publicSlug}/${publicItemId}`);
  });

  it('resolves an item only through its own public list', async () => {
    await expect(
      getPublicWishlistItem(userA.username, publicSlug, publicItemId)
    ).resolves.not.toBeNull();
    await expect(
      getPublicWishlistItem(userA.username, publicWishlistId, publicItemId)
    ).resolves.not.toBeNull();

    // Another list, another owner, a private/archived list or an archived item
    // never exposes the item — there is no global item lookup.
    await expect(
      getPublicWishlistItem(userA.username, publicSlug, privateItemId)
    ).resolves.toBeNull();
    await expect(
      getPublicWishlistItem(userA.username, privateSlug, publicItemId)
    ).resolves.toBeNull();
    await expect(
      getPublicWishlistItem(userA.username, archivedSlug, publicItemId)
    ).resolves.toBeNull();
    await expect(
      getPublicWishlistItem(userB.username, publicSlug, publicItemId)
    ).resolves.toBeNull();
    await expect(
      getPublicWishlistItem(userA.username, publicSlug, archivedItemId)
    ).resolves.toBeNull();
    await expect(
      getPublicWishlistItem(userA.username, publicItemId, publicSlug)
    ).resolves.toBeNull();
  });

  it('identifies only items inside public, active lists for the proxy check', async () => {
    await expect(hasPublicWishlistItem(userA.username, publicSlug, publicItemId)).resolves.toBe(
      true
    );
    await expect(
      hasPublicWishlistItem(userA.username, publicWishlistId, publicItemId)
    ).resolves.toBe(true);
    await expect(hasPublicWishlistItem(userA.username, publicSlug, privateItemId)).resolves.toBe(
      false
    );
    await expect(hasPublicWishlistItem(userA.username, privateSlug, publicItemId)).resolves.toBe(
      false
    );
    await expect(hasPublicWishlistItem(userA.username, publicSlug, archivedItemId)).resolves.toBe(
      false
    );
    await expect(hasPublicWishlistItem(userA.username, publicSlug, 'no-such-item')).resolves.toBe(
      false
    );
  });

  it('only selects public-safe fields on the product page', async () => {
    const item = await getPublicWishlistItem(userA.username, publicSlug, publicItemId);

    expect(item).not.toBeNull();
    expect(item!.title).toBe('Public item');
    expect(item!.wishlist.owner).not.toHaveProperty('email');
    expect(item).not.toHaveProperty('notes');
    expect(item).not.toHaveProperty('targetPrice');
    expect(item).not.toHaveProperty('purchased');
    expect(item).not.toHaveProperty('metadata');
  });

  it('renders the shared 404 for items outside the list or in private lists', async () => {
    const misses = [
      { username: userA.username, wishlist: publicSlug, item: privateItemId },
      { username: userA.username, wishlist: privateSlug, item: publicItemId },
      { username: userB.username, wishlist: publicSlug, item: publicItemId },
      { username: userA.username, wishlist: publicSlug, item: archivedItemId },
      { username: userA.username, wishlist: publicSlug, item: 'no-such-item' },
    ];

    for (const params of misses) {
      await expect(itemPage.default({ params: Promise.resolve(params) })).rejects.toThrow();
    }
  });

  it('returns public metadata and throws for private or archived lists', async () => {
    const publicMetadata = await publicPage.generateMetadata({
      params: Promise.resolve({ username: userA.username, wishlist: publicSlug }),
    });
    expect(String(publicMetadata.title)).toContain('Public list title');
    expect(publicMetadata.alternates?.canonical).toBe(`/${userA.username}/${publicSlug}`);

    // Proxy makes the normal request a real pre-stream 404. This guard keeps a
    // direct RSC/prefetch miss from leaking a private title into metadata.
    await expect(
      publicPage.generateMetadata({
        params: Promise.resolve({ username: userA.username, wishlist: privateSlug }),
      })
    ).rejects.toThrow();
    await expect(
      publicPage.generateMetadata({
        params: Promise.resolve({ username: userA.username, wishlist: archivedSlug }),
      })
    ).rejects.toThrow();
  });

  it('keeps the shared 404 UI noindex', async () => {
    const notFoundPage = await import('@/app/not-found');
    expect(notFoundPage.metadata.robots).toEqual({ index: false, follow: false });
  });

  it('persists a visibility change made by the owner', async () => {
    const wishlist = await prisma.wishlist.findFirstOrThrow({
      where: { ownerId: userA.id, slug: privateSlug },
    });

    const makePublic = await actions.updateWishlistAction(
      { success: false },
      formData({
        wishlistId: wishlist.id,
        title: 'Private list',
        description: '',
        visibility: 'PUBLIC',
        icon: '',
        color: '',
      })
    );
    expect(makePublic.success).toBe(true);
    expect(
      (await prisma.wishlist.findUniqueOrThrow({ where: { id: wishlist.id } })).visibility
    ).toBe('PUBLIC');

    const makePrivate = await actions.updateWishlistAction(
      { success: false },
      formData({
        wishlistId: wishlist.id,
        title: 'Private list',
        description: '',
        visibility: 'PRIVATE',
        icon: '',
        color: '',
      })
    );
    expect(makePrivate.success).toBe(true);
    expect(
      (await prisma.wishlist.findUniqueOrThrow({ where: { id: wishlist.id } })).visibility
    ).toBe('PRIVATE');
  });

  it("does not let another account publish someone else's list", async () => {
    const wishlist = await prisma.wishlist.findFirstOrThrow({
      where: { ownerId: userA.id, slug: privateSlug },
    });

    session.user = { id: userB.id, role: 'USER' };
    const result = await actions.updateWishlistAction(
      { success: false },
      formData({
        wishlistId: wishlist.id,
        title: 'Hijacked',
        description: '',
        visibility: 'PUBLIC',
        icon: '',
        color: '',
      })
    );

    expect(result.success).toBe(false);
    expect(result.error).toBe('Wishlist not found.');
    const stored = await prisma.wishlist.findUniqueOrThrow({ where: { id: wishlist.id } });
    expect(stored.visibility).toBe('PRIVATE');
    expect(stored.title).toBe('Private list');
  });
});
