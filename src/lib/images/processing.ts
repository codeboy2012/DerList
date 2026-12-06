/**
 * Product image handling.
 *
 * Two account-level preferences are applied whenever a product is imported or
 * saved:
 *
 * - `mainImageOnly` discards additional images and keeps the primary one.
 * - `autoRemoveBackground` sends the primary image to a self-hosted rembg
 *   service and stores the transparent PNG as a normal upload.
 *
 * Background removal is on by default for every account. Without
 * `IMAGE_REMOVAL_URL` nothing is processed and the original image is kept, so
 * saving a product never fails because an external service is missing.
 *
 * The model defaults to `u2net`. rembg's own default is `bria-rmbg`, whose
 * weights need a paid commercial license; u2net is a smaller, permissively
 * licensed general-purpose model. Operators can override the model, but are
 * responsible for checking its license.
 */

import { randomBytes } from 'crypto';
import { readFile } from 'fs/promises';
import { extname, join } from 'path';
import { prisma } from '@/lib/prisma';
import { safeFetch } from '@/lib/security/safe-fetch';
import { getStorage } from '@/lib/uploads';
import { resolveUploadPath } from '@/lib/uploads/path';

export interface ImagePreferences {
  autoRemoveBackground: boolean;
  mainImageOnly: boolean;
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const DEFAULT_REMOVAL_TIMEOUT_MS = 20_000;
const DEFAULT_REMOVAL_MODEL = 'u2net';

const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export async function getImagePreferences(userId: string): Promise<ImagePreferences> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { autoRemoveBackground: true, mainImageOnly: true },
  });

  return user ?? { autoRemoveBackground: true, mainImageOnly: false };
}

export function isBackgroundRemovalConfigured(): boolean {
  return Boolean(process.env.IMAGE_REMOVAL_URL?.trim());
}

/**
 * The rembg model requested for every image. Keeping this explicit avoids
 * rembg's non-commercial default when an operator has not chosen a model.
 */
export function getBackgroundRemovalModel(): string {
  return process.env.IMAGE_REMOVAL_MODEL?.trim() || DEFAULT_REMOVAL_MODEL;
}

interface SourceImage {
  buffer: Buffer;
  extension: string;
  mimeType: string;
}

/**
 * Read either one of our own uploads or a remote product image. Remote URLs go
 * through the SSRF-safe fetcher; local paths are confined to the upload root.
 */
async function readSourceImage(imageUrl: string): Promise<SourceImage | null> {
  if (imageUrl.startsWith('/uploads/')) {
    const uploadDir = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
    const relativePath = imageUrl.slice('/uploads/'.length);
    const resolved = resolveUploadPath(uploadDir, relativePath.split('/'));
    if (!resolved.ok) return null;

    const extension = extname(resolved.absolutePath).toLowerCase();
    const mimeType = MIME_BY_EXTENSION[extension];
    if (!mimeType) return null;

    const buffer = await readFile(resolved.absolutePath);
    if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
    return { buffer, extension, mimeType };
  }

  let parsed: URL;
  try {
    parsed = new URL(imageUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const response = await safeFetch(
    parsed.toString(),
    { headers: { Accept: 'image/*' } },
    { maxResponseBytes: MAX_IMAGE_BYTES, timeoutMs: 12_000 }
  );
  if (!response.ok) return null;

  const mimeType = (response.headers.get('content-type') ?? '').split(';')[0].trim();
  if (!mimeType.startsWith('image/')) return null;

  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;

  return {
    buffer,
    mimeType,
    extension: mimeType === 'image/png' ? '.png' : mimeType === 'image/webp' ? '.webp' : '.jpg',
  };
}

/**
 * Remove the background from one image and store the result.
 *
 * @returns the `/uploads/...` URL, or null when the service is unavailable,
 * the image cannot be read, or the service returns an error.
 */
export async function removeImageBackground(
  imageUrl: string,
  userId: string
): Promise<string | null> {
  const baseUrl = process.env.IMAGE_REMOVAL_URL?.trim();
  if (!baseUrl) return null;

  const configuredTimeout = Number(process.env.IMAGE_REMOVAL_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(configuredTimeout) && configuredTimeout > 0
      ? configuredTimeout
      : DEFAULT_REMOVAL_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const source = await readSourceImage(imageUrl);
    if (!source) return null;

    const form = new FormData();
    const filename = `source${source.extension}`;
    form.set(
      'file',
      new Blob([new Uint8Array(source.buffer)], { type: source.mimeType }),
      filename
    );

    const endpoint = new URL(`${baseUrl.replace(/\/+$/, '')}/api/remove`);
    endpoint.searchParams.set('model', getBackgroundRemovalModel());

    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const result = Buffer.from(await response.arrayBuffer());
    if (result.length === 0) return null;

    const storage = getStorage();
    const outputName = `${randomBytes(16).toString('hex')}.png`;
    const storagePath = await storage.save(result, outputName, 'products');

    await prisma.media.create({
      data: {
        originalName: `${outputName}`,
        filename: outputName,
        mimeType: 'image/png',
        size: result.length,
        storagePath,
        uploadedById: userId,
        purpose: 'product_image',
      },
    });

    return storage.getUrl(storagePath);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Apply both preferences to an image set.
 *
 * Extra images are dropped when `mainImageOnly` is set. Only the primary image
 * is background-processed: a gallery can contain dozens of images, and the
 * primary image is the one every product view uses.
 */
export async function applyImagePreferences({
  userId,
  image,
  extraImages = [],
}: {
  userId: string;
  image?: string | null;
  extraImages?: string[];
}): Promise<{ image: string | null; extraImages: string[] }> {
  const preferences = await getImagePreferences(userId);

  let nextImage = image?.trim() || null;
  const nextExtraImages = preferences.mainImageOnly
    ? []
    : extraImages.filter((entry) => typeof entry === 'string' && entry.trim().length > 0);

  if (preferences.autoRemoveBackground && nextImage) {
    const processed = await removeImageBackground(nextImage, userId);
    if (processed) nextImage = processed;
  }

  return { image: nextImage, extraImages: nextExtraImages };
}
