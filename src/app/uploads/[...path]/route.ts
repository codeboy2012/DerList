/**
 * GET /uploads/[...path]
 *
 * Serves uploaded files from the persistent uploads directory.
 *
 * Security:
 * - Uploads are private by default: the Media row must belong to the caller
 *   (admins may review any file). Anonymous callers get the same 404 as a
 *   missing file.
 * - The one exception is an upload referenced by a visible item on a PUBLIC,
 *   non-archived wishlist. That exact file is readable by anyone; every other
 *   upload still requires ownership or admin access.
 * - A file that exists on disk without a Media row is never served.
 * - Path traversal prevention via `resolveUploadPath`, which compares resolved
 *   paths with `path.relative` (works on Windows and POSIX) instead of string
 *   prefixing.
 * - Responses are private and non-scriptable.
 *
 * Caching:
 * - Owner/admin reads are `private`. Public wishlist images use a short
 *   public cache (`max-age=60`), so unpublishing can leave an already-cached
 *   copy readable for up to 60 seconds after the server starts returning 404.
 */

import { constants } from 'fs';
import { open } from 'fs/promises';
import { join } from 'path';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { resolveUploadPath } from '@/lib/uploads/path';

export const dynamic = 'force-dynamic';

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');

/** Map file extensions to MIME types. SVG is intentionally absent. */
const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
};

function getMimeType(filename: string): string {
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex < 0) return 'application/octet-stream';
  return MIME_TYPES[filename.slice(dotIndex).toLowerCase()] ?? 'application/octet-stream';
}

function notFound(): Response {
  return new Response('Not Found', { status: 404 });
}

/**
 * True only while the uploader's exact file is displayed by a visible item on
 * their own public, non-archived wishlist. Archived items are excluded because
 * public pages do not render them, and the owner match prevents someone from
 * publishing another account's private upload by referencing its path.
 */
async function isPublicWishlistImage(storagePath: string, uploadedById: string): Promise<boolean> {
  const item = await prisma.wishlistItem.findFirst({
    where: {
      image: `/uploads/${storagePath}`,
      archived: false,
      wishlist: { ownerId: uploadedById, visibility: 'PUBLIC', archived: false },
    },
    select: { id: true },
  });

  return item !== null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const user = await getCurrentUser();

  const { path: segments } = await params;
  const resolvedPath = resolveUploadPath(UPLOAD_DIR, segments);

  if (!resolvedPath.ok) {
    return new Response('Forbidden', { status: 403 });
  }

  // Only files registered as Media are readable. Media.storagePath uses
  // forward slashes; resolveUploadPath normalises to it.
  const media = await prisma.media.findFirst({
    where: { storagePath: resolvedPath.relativePath },
    select: { uploadedById: true },
  });

  if (!media) return notFound();

  const canReadPrivately =
    user !== null &&
    (media.uploadedById === user.id || user.role === 'ADMIN' || user.role === 'OWNER');
  const isPublic =
    !canReadPrivately &&
    (await isPublicWishlistImage(resolvedPath.relativePath, media.uploadedById));

  if (!canReadPrivately && !isPublic) {
    return notFound();
  }

  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    // Open once and use that descriptor for both the metadata check and the
    // read. Checking a path with stat() and then reopening it allows the file
    // (or a symlink) to be swapped between the two operations.
    const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);
    handle = await open(resolvedPath.absolutePath, flags);
    const fileStat = await handle.stat();
    if (!fileStat.isFile()) return notFound();

    const fileBuffer = await handle.readFile();

    return new Response(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': getMimeType(resolvedPath.absolutePath),
        'Content-Length': String(fileStat.size),
        'Cache-Control': isPublic ? 'public, max-age=60' : 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('Uploads: failed to read file', {
        storagePath: resolvedPath.relativePath,
        code: (error as NodeJS.ErrnoException).code,
      });
    }
    return notFound();
  } finally {
    await handle?.close().catch(() => undefined);
  }
}
