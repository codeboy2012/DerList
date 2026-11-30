/**
 * Public wishlist upload access.
 *
 * An upload becomes readable without a session only when the exact file is
 * rendered by a non-archived item on a PUBLIC, non-archived wishlist. Every
 * other upload keeps the owner/admin check.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const session: { user: { id: string; role: 'USER' } | null } = { user: null };

vi.mock('@/lib/auth', () => ({
  getCurrentUser: async () => session.user,
}));

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)('public wishlist uploads', () => {
  let prisma: typeof import('@/lib/prisma').prisma;
  let uploadsGET: typeof import('@/app/uploads/[...path]/route').GET;

  let owner: { id: string };
  let otherUser: { id: string };
  let publicWishlistId: string;
  let privateWishlistId: string;
  let archivedWishlistId: string;

  let uploadDir: string;
  let previousUploadDir: string | undefined;

  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const publicPath = `products/public-${suffix}.png`;
  const privatePath = `products/private-${suffix}.png`;
  const archivedWishlistPath = `products/archived-list-${suffix}.png`;
  const archivedItemPath = `products/archived-item-${suffix}.png`;
  const orphanPath = `products/orphan-${suffix}.png`;
  const otherOwnerPath = `products/other-owner-${suffix}.png`;

  beforeAll(async () => {
    ({ prisma } = await import('@/lib/prisma'));

    uploadDir = await mkdtemp(join(tmpdir(), 'derlist-public-uploads-'));
    previousUploadDir = process.env.UPLOAD_DIR;
    process.env.UPLOAD_DIR = uploadDir;
    await mkdir(join(uploadDir, 'products'), { recursive: true });

    for (const path of [
      publicPath,
      privatePath,
      archivedWishlistPath,
      archivedItemPath,
      orphanPath,
      otherOwnerPath,
    ]) {
      await writeFile(join(uploadDir, path), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    }

    uploadsGET = (await import('@/app/uploads/[...path]/route')).GET;

    const makeUser = (label: string) =>
      prisma.user.create({
        data: {
          email: `public-uploads-${label}-${suffix}@example.test`,
          username: `public-uploads-${label}-${suffix}`,
          displayName: `Public Uploads ${label}`,
          passwordHash: 'not-a-real-hash',
          role: 'USER',
        },
        select: { id: true },
      });

    owner = await makeUser('owner');
    otherUser = await makeUser('other');

    const publicWishlist = await prisma.wishlist.create({
      data: {
        ownerId: owner.id,
        title: 'Public uploads',
        slug: `public-uploads-${suffix}`,
        visibility: 'PUBLIC',
      },
      select: { id: true },
    });
    publicWishlistId = publicWishlist.id;

    const privateWishlist = await prisma.wishlist.create({
      data: {
        ownerId: owner.id,
        title: 'Private uploads',
        slug: `private-uploads-${suffix}`,
        visibility: 'PRIVATE',
      },
      select: { id: true },
    });
    privateWishlistId = privateWishlist.id;

    const archivedWishlist = await prisma.wishlist.create({
      data: {
        ownerId: owner.id,
        title: 'Archived public uploads',
        slug: `archived-public-uploads-${suffix}`,
        visibility: 'PUBLIC',
        archived: true,
      },
      select: { id: true },
    });
    archivedWishlistId = archivedWishlist.id;

    for (const path of [
      publicPath,
      privatePath,
      archivedWishlistPath,
      archivedItemPath,
      orphanPath,
    ]) {
      await prisma.media.create({
        data: {
          originalName: path.split('/').pop()!,
          filename: path.split('/').pop()!,
          mimeType: 'image/png',
          size: 4,
          storagePath: path,
          uploadedById: owner.id,
          purpose: 'product_image',
        },
      });
    }

    await prisma.wishlistItem.create({
      data: {
        wishlistId: publicWishlistId,
        title: 'Public image item',
        image: `/uploads/${publicPath}`,
      },
    });
    await prisma.wishlistItem.create({
      data: {
        wishlistId: privateWishlistId,
        title: 'Private image item',
        image: `/uploads/${privatePath}`,
      },
    });
    await prisma.wishlistItem.create({
      data: {
        wishlistId: archivedWishlistId,
        title: 'Archived wishlist image item',
        image: `/uploads/${archivedWishlistPath}`,
      },
    });
    await prisma.wishlistItem.create({
      data: {
        wishlistId: publicWishlistId,
        title: 'Archived item image',
        image: `/uploads/${archivedItemPath}`,
        archived: true,
      },
    });

    // A different uploader's file must not become public just because someone
    // else references its path from their own public wishlist.
    await prisma.media.create({
      data: {
        originalName: 'other-owner.png',
        filename: `other-owner-${suffix}.png`,
        mimeType: 'image/png',
        size: 4,
        storagePath: otherOwnerPath,
        uploadedById: otherUser.id,
        purpose: 'product_image',
      },
    });
    await prisma.wishlistItem.create({
      data: {
        wishlistId: publicWishlistId,
        title: 'Borrowed private image',
        image: `/uploads/${otherOwnerPath}`,
      },
    });
  });

  afterAll(async () => {
    if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previousUploadDir;

    if (prisma) {
      await prisma.user.deleteMany({ where: { id: { in: [owner.id, otherUser.id] } } });
      await prisma.$disconnect();
    }
    if (uploadDir) await rm(uploadDir, { recursive: true, force: true });
  });

  function get(path: string) {
    return uploadsGET(new Request(`http://localhost/uploads/${path}`), {
      params: Promise.resolve({ path: [path] }),
    });
  }

  it('serves an image used on a public, active wishlist to anonymous visitors', async () => {
    session.user = null;

    const response = await get(publicPath);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('cache-control')).toContain('public');
  });

  it('serves the same public image to a different signed-in account', async () => {
    session.user = { id: otherUser.id, role: 'USER' };

    await expect(get(publicPath)).resolves.toMatchObject({ status: 200 });
  });

  it('does not serve images used only on a private wishlist', async () => {
    session.user = null;
    expect((await get(privatePath)).status).toBe(404);

    session.user = { id: otherUser.id, role: 'USER' };
    expect((await get(privatePath)).status).toBe(404);
  });

  it('does not serve images from an archived public wishlist', async () => {
    session.user = null;
    expect((await get(archivedWishlistPath)).status).toBe(404);
  });

  it('does not serve images from archived items on a public wishlist', async () => {
    session.user = null;
    expect((await get(archivedItemPath)).status).toBe(404);
  });

  it('does not serve media that no wishlist references', async () => {
    session.user = null;
    expect((await get(orphanPath)).status).toBe(404);
  });

  it("does not publish another uploader's file via a public wishlist", async () => {
    session.user = null;
    expect((await get(otherOwnerPath)).status).toBe(404);
  });

  it('keeps private owner access and stops public access when the list is made private', async () => {
    session.user = { id: owner.id, role: 'USER' };
    const ownerResponse = await get(privatePath);
    expect(ownerResponse.status).toBe(200);
    expect(ownerResponse.headers.get('cache-control')).toContain('private');

    await prisma.wishlist.update({
      where: { id: publicWishlistId },
      data: { visibility: 'PRIVATE' },
    });

    session.user = null;
    expect((await get(publicPath)).status).toBe(404);

    await prisma.wishlist.update({
      where: { id: publicWishlistId },
      data: { visibility: 'PUBLIC' },
    });
  });
});
