import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { applyImagePreferences } from '@/lib/images/processing';
import { universalImport } from '@/lib/importers';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { parseHttpUrl, toSafeImageSrc } from '@/lib/security/url';

/**
 * POST /api/share-target
 *
 * Saves a product shared from a phone's share sheet. The PWA share target opens
 * /share-target, which posts here after the user picks a collection.
 *
 * The URL is the only input that triggers a network read, and it must be an
 * absolute http(s) URL. Importing is best-effort: a failed read still saves the
 * link and title so the user does not lose the product.
 */

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_URL_LENGTH = 2048;
const MAX_TITLE_LENGTH = 200;
const MAX_TEXT_LENGTH = 4000;

function cleanString(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function extractFirstUrl(value: string): string {
  const match = value.match(/https?:\/\/[^\s<>"']+/i);
  return match?.[0] ?? '';
}

function titleFromText(value: string): string {
  const line = value
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0 && !/^https?:\/\//i.test(entry));
  return line ? line.slice(0, MAX_TITLE_LENGTH) : '';
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: 'Sign in to save a product.' }, { status: 401 });
  }

  const limit = checkRateLimit(`share-target:${user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return Response.json(
      { success: false, error: 'Too many saves. Wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 20_000) {
    return Response.json({ success: false, error: 'Shared data is too large.' }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ success: false, error: 'Invalid request body.' }, { status: 400 });
  }

  const wishlistId = cleanString(body.wishlistId, 100);
  const rawUrl = cleanString(body.url, MAX_URL_LENGTH);
  const sharedTitle = cleanString(body.title, MAX_TITLE_LENGTH);
  const sharedText = cleanString(body.text, MAX_TEXT_LENGTH);

  if (!wishlistId) {
    return Response.json({ success: false, error: 'Choose a collection.' }, { status: 400 });
  }

  const wishlist = await prisma.wishlist.findFirst({
    where: { id: wishlistId, ownerId: user.id, archived: false },
    select: { id: true },
  });

  if (!wishlist) {
    return Response.json({ success: false, error: 'Collection not found.' }, { status: 404 });
  }

  const candidateUrl = rawUrl || extractFirstUrl(sharedText);
  const parsedUrl = candidateUrl ? parseHttpUrl(candidateUrl) : null;

  if (rawUrl && !parsedUrl) {
    return Response.json(
      { success: false, error: 'Only http and https links can be imported.' },
      { status: 400 }
    );
  }

  const fallbackTitle = sharedTitle || titleFromText(sharedText);

  if (!parsedUrl && !fallbackTitle) {
    return Response.json(
      { success: false, error: 'Add a product link or a title.' },
      { status: 400 }
    );
  }

  let draft: Awaited<ReturnType<typeof universalImport>>['drafts'][number] | null = null;
  if (parsedUrl) {
    try {
      const result = await universalImport(parsedUrl.toString());
      draft = result.drafts[0] ?? null;
    } catch {
      // The link is still worth saving when the page cannot be read.
      draft = null;
    }
  }

  const title =
    draft?.title?.trim().slice(0, MAX_TITLE_LENGTH) ||
    fallbackTitle ||
    parsedUrl?.hostname ||
    'Shared product';

  const draftUrl = draft?.url ? parseHttpUrl(draft.url) : null;
  const productUrl = draftUrl ? draftUrl.toString() : (parsedUrl?.toString() ?? null);

  const draftImage = toSafeImageSrc(draft?.image ?? null);
  let image = draftImage;
  if (draftImage) {
    try {
      const prepared = await applyImagePreferences({ userId: user.id, image: draftImage });
      if (prepared.image) image = prepared.image;
    } catch {
      // Image preferences are optional; keep the original on any failure.
    }
  }

  const rawPrice = draft?.currentPrice;
  const currentPrice =
    typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice >= 0
      ? Math.min(rawPrice, 99_999_999.99)
      : null;

  const rawCurrency = (draft?.currency ?? 'USD').trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : 'USD';

  const lastItem = await prisma.wishlistItem.findFirst({
    where: { wishlistId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  const position = (lastItem?.position ?? -1) + 1;

  const notes =
    !draft && sharedText && sharedText !== candidateUrl ? sharedText.slice(0, 2000) : null;

  const item = await prisma.wishlistItem.create({
    data: {
      wishlistId,
      title,
      description: draft?.description?.trim() ? draft.description.trim().slice(0, 2000) : null,
      notes,
      url: productUrl,
      image,
      brand: draft?.brand?.trim().slice(0, 100) || null,
      retailer: draft?.retailer?.trim().slice(0, 100) || null,
      currentPrice,
      currency,
      position,
    },
    select: { id: true, title: true },
  });

  revalidatePath(`/wishlists/${wishlistId}`);
  revalidatePath('/wishlists');
  revalidatePath('/dashboard');

  return Response.json({ success: true, itemTitle: item.title, itemId: item.id });
}
