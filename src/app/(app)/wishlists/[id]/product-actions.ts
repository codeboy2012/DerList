'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { applyImagePreferences } from '@/lib/images/processing';
import { prisma } from '@/lib/prisma';
import { isUniqueViolationOn } from '@/lib/prisma-errors';
import { importProductFromUrl } from '@/lib/products';
import {
  confirmImportSchema,
  createManualProductSchema,
  importUrlSchema,
} from '@/lib/validations/product';
import type { ActionState } from '../../../(auth)/actions';

// ─────────────────────────────────────────────────────────────────────────────
// Helper: verify user owns the wishlist
// ─────────────────────────────────────────────────────────────────────────────

async function verifyOwnership(wishlistId: string, userId: string): Promise<boolean> {
  const wl = await prisma.wishlist.findUnique({
    where: { id: wishlistId },
    select: { ownerId: true },
  });
  return wl?.ownerId === userId;
}

// ─────────────────────────────────────────────────────────────────────────────
// Import Product (Step 1: Fetch & Preview)
// ─────────────────────────────────────────────────────────────────────────────

export interface ImportPreviewState {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  preview?: {
    canonicalUrl: string;
    normalizedUrl: string;
    domain: string | null;
    retailer: string | null;
    title: string;
    description: string | null;
    brand: string | null;
    sku: string | null;
    mpn: string | null;
    gtin: string | null;
    image: string | null;
    gallery: string[];
    currentPrice: number | null;
    currency: string;
    inStock: boolean | null;
    availability: string | null;
    confidence: number;
    priceSource: string;
    priceCandidates: Array<{
      method: string;
      price: number;
      currency: string | null;
      confidence: number;
      reason: string;
    }>;
    needsReview: boolean;
  };
}

/**
 * Server Action: Fetch product data from a URL and return a preview.
 * Does not save to DB yet — the user confirms first.
 */
export async function fetchImportPreviewAction(
  _prevState: ImportPreviewState,
  formData: FormData
): Promise<ImportPreviewState> {
  await requireUser();

  const raw = { url: formData.get('url') };
  const parsed = importUrlSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const result = await importProductFromUrl(parsed.data.url);
  if (!result.success) {
    return { success: false, error: result.error };
  }

  return { success: true, preview: result.data };
}

// ─────────────────────────────────────────────────────────────────────────────
// Confirm Import (Step 2: Save product + add to wishlist)
// ─────────────────────────────────────────────────────────────────────────────

export async function confirmImportAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const wishlistId = formData.get('wishlistId') as string;

  if (!(await verifyOwnership(wishlistId, user.id))) {
    return { success: false, error: 'Wishlist not found.' };
  }

  const raw = {
    canonicalUrl: formData.get('canonicalUrl'),
    normalizedUrl: formData.get('normalizedUrl'),
    domain: formData.get('domain') || null,
    retailer: formData.get('retailer') || null,
    title: formData.get('title'),
    description: formData.get('description') || null,
    brand: formData.get('brand') || null,
    sku: formData.get('sku') || null,
    mpn: formData.get('mpn') || null,
    gtin: formData.get('gtin') || null,
    image: formData.get('image') || null,
    gallery: formData.get('gallery') || '[]',
    currentPrice: formData.get('currentPrice') || null,
    currency: formData.get('currency') || 'USD',
    inStock:
      formData.get('inStock') === 'true'
        ? true
        : formData.get('inStock') === 'false'
          ? false
          : null,
    availability: formData.get('availability') || null,
  };

  const parsed = confirmImportSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: 'Invalid product data.' };
  }

  const data = parsed.data;

  let gallery: string[] = [];
  try {
    const parsedGallery: unknown = JSON.parse(data.gallery);
    if (Array.isArray(parsedGallery)) {
      gallery = parsedGallery.filter((entry): entry is string => typeof entry === 'string');
    }
  } catch {
    /* ignore malformed gallery JSON */
  }

  const preparedImages = await applyImagePreferences({
    userId: user.id,
    image: data.image,
    extraImages: gallery,
  });

  // ── Resolve the shared Product record ──
  // Product rows are global, so an identifier or title match can point at a
  // record another account added by hand. Only accounts that already track a
  // product may refresh it from this form; otherwise the row is left untouched
  // and only the price observation is appended.
  const trackedByUser = {
    wishlistItems: { some: { wishlist: { ownerId: user.id } } },
  } as const;

  let product = await prisma.product.findUnique({
    where: { canonicalUrl: data.canonicalUrl },
    select: { id: true, currentPrice: true },
  });

  // Enhanced duplicate detection: check SKU, GTIN, MPN. These identifiers are
  // not unique, so they are only matched inside this account's own collection.
  if (!product && data.sku && data.retailer) {
    product = await prisma.product.findFirst({
      where: { sku: data.sku, retailer: data.retailer, ...trackedByUser },
      select: { id: true, currentPrice: true },
    });
  }

  if (!product && data.gtin) {
    product = await prisma.product.findFirst({
      where: { gtin: data.gtin, ...trackedByUser },
      select: { id: true, currentPrice: true },
    });
  }

  if (!product && data.mpn && data.brand) {
    product = await prisma.product.findFirst({
      where: { mpn: data.mpn, brand: data.brand, ...trackedByUser },
      select: { id: true, currentPrice: true },
    });
  }

  // Also try matching by normalized title + brand (fuzzy deduplication)
  if (!product && data.title && data.brand) {
    product = await prisma.product.findFirst({
      where: {
        title: data.title,
        brand: data.brand,
        retailer: data.retailer,
        ...trackedByUser,
      },
      select: { id: true, currentPrice: true },
    });
  }

  // ── Duplicate prevention: before any product write ──
  // Covers an item already linked to this product and a manual item with the
  // same URL. Running it first means a rejected confirm writes nothing.
  const existingItem = await prisma.wishlistItem.findFirst({
    where: {
      wishlistId,
      OR: [...(product ? [{ productId: product.id }] : []), { url: data.canonicalUrl }],
    },
    select: { id: true, title: true },
  });

  if (existingItem) {
    return {
      success: false,
      error: `This product is already in this wishlist: "${existingItem.title}". Use the existing item instead.`,
    };
  }

  const productExisted = product !== null;
  let alreadyTracked = false;

  if (product) {
    alreadyTracked =
      (await prisma.wishlistItem.findFirst({
        where: { productId: product.id, wishlist: { ownerId: user.id } },
        select: { id: true },
      })) !== null;

    // Reuse existing product — update pricing if newer. A product that only
    // another account tracks is never rewritten from this form.
    if (alreadyTracked) {
      const oldPrice = product.currentPrice;
      const newPrice = data.currentPrice;

      await prisma.product.update({
        where: { id: product.id },
        data: {
          currentPrice: newPrice,
          currency: data.currency,
          inStock: data.inStock,
          availability: data.availability,
          lastFetchedAt: new Date(),
        },
      });

      // Record price history and change if price differs
      if (newPrice != null && String(oldPrice) !== String(newPrice)) {
        await prisma.priceHistory.create({
          data: {
            productId: product.id,
            price: newPrice,
            currency: data.currency,
            availability: data.availability,
          },
        });
        await prisma.productChange.create({
          data: {
            productId: product.id,
            changeType: 'PRICE',
            oldValue: oldPrice != null ? String(oldPrice) : null,
            newValue: String(newPrice),
          },
        });
      }
    }
  } else {
    // Create new product record
    try {
      product = await prisma.product.create({
        data: {
          canonicalUrl: data.canonicalUrl,
          normalizedUrl: data.normalizedUrl,
          domain: data.domain,
          retailer: data.retailer,
          title: data.title,
          description: data.description,
          brand: data.brand,
          sku: data.sku,
          mpn: data.mpn,
          gtin: data.gtin,
          image: preparedImages.image,
          gallery:
            preparedImages.extraImages.length > 0
              ? JSON.stringify(preparedImages.extraImages)
              : null,
          currentPrice: data.currentPrice,
          currency: data.currency,
          inStock: data.inStock,
          availability: data.availability,
          source: 'IMPORTED',
          lastFetchedAt: new Date(),
        },
      });
    } catch (error) {
      // A concurrent confirm created this canonical URL first. Reuse that row
      // instead of failing, and leave it untouched. Any other unique violation
      // is a real error and must not be mistaken for this race.
      if (!isUniqueViolationOn(error, 'canonicalUrl', 'products')) throw error;
      product = await prisma.product.findUnique({
        where: { canonicalUrl: data.canonicalUrl },
        select: { id: true, currentPrice: true },
      });
      if (!product) throw error;
    }
  }

  // Every confirm that did not refresh the canonical row still records its
  // price: a first link to a product another account tracks, or the initial
  // record of a product this confirm creates. `extractionMethod` marks the
  // former as form-supplied rather than a verified fetch. Change records stay
  // reserved for real transitions of the canonical row, so none is written.
  const importObservation =
    !alreadyTracked && data.currentPrice != null
      ? {
          productId: product.id,
          price: data.currentPrice,
          currency: data.currency,
          availability: data.availability,
          ...(productExisted ? { extractionMethod: 'import-confirm' } : {}),
        }
      : null;

  // Get next position in wishlist
  const lastItem = await prisma.wishlistItem.findFirst({
    where: { wishlistId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  const position = (lastItem?.position ?? -1) + 1;

  // The item and its observation are written together so a failure cannot
  // leave a half-applied confirm.
  await prisma.$transaction(async (tx) => {
    await tx.wishlistItem.create({
      data: {
        wishlistId,
        productId: product.id,
        title: data.title,
        description: data.description,
        url: data.canonicalUrl,
        image: preparedImages.image,
        brand: data.brand,
        retailer: data.retailer,
        currentPrice: data.currentPrice,
        currency: data.currency,
        position,
      },
    });

    if (importObservation) {
      await tx.priceHistory.create({ data: importObservation });
    }
  });

  // Auto-queue product for background refresh, first run in 12 hours.
  const { enqueueProductRefresh } = await import('@/lib/jobs/queue');
  await enqueueProductRefresh(product.id, new Date(Date.now() + 12 * 60 * 60 * 1000));

  revalidatePath(`/wishlists/${wishlistId}`);
  revalidatePath('/dashboard');
  return { success: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Create Manual Product
// ─────────────────────────────────────────────────────────────────────────────

export async function createManualProductAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const wishlistId = formData.get('wishlistId') as string;

  if (!(await verifyOwnership(wishlistId, user.id))) {
    return { success: false, error: 'Wishlist not found.' };
  }

  const raw = {
    title: formData.get('title'),
    description: formData.get('description'),
    url: formData.get('url'),
    image: formData.get('image'),
    brand: formData.get('brand'),
    retailer: formData.get('retailer'),
    currentPrice: formData.get('currentPrice'),
    currency: formData.get('currency') || 'USD',
    sku: formData.get('sku'),
  };

  const parsed = createManualProductSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;
  const preparedImage = (await applyImagePreferences({ userId: user.id, image: data.image })).image;

  // Extra wishlist-item-level fields (not part of the Product record)
  const category = (formData.get('category') as string | null)?.trim() || null;
  const originalPriceRaw = formData.get('originalPrice') as string | null;
  const originalPrice = originalPriceRaw ? parseFloat(originalPriceRaw) : null;
  const dealInfo = (formData.get('dealInfo') as string | null)?.trim() || null;

  const url = data.url?.trim() || null;

  // Reuse the shared Product row for this URL (canonical URL is globally
  // unique) instead of creating a second one. It is never overwritten here.
  const existingProduct = url
    ? await prisma.product.findUnique({ where: { canonicalUrl: url }, select: { id: true } })
    : null;

  // ── Duplicate prevention: runs before any write ──
  // Creating the Product first meant a duplicate URL aborted on the unique
  // canonical-URL constraint with a 500 and left an orphan product row behind.
  if (url) {
    const existingByUrl = await prisma.wishlistItem.findFirst({
      where: {
        wishlistId,
        OR: [{ url }, ...(existingProduct ? [{ productId: existingProduct.id }] : [])],
      },
      select: { id: true, title: true },
    });
    if (existingByUrl) {
      return {
        success: false,
        error: `This product is already in this wishlist: "${existingByUrl.title}".`,
      };
    }
  }

  // Get next position
  const lastItem = await prisma.wishlistItem.findFirst({
    where: { wishlistId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  const position = (lastItem?.position ?? -1) + 1;

  const itemData = {
    wishlistId,
    title: data.title,
    description: data.description || null,
    url,
    image: preparedImage,
    brand: data.brand || null,
    retailer: data.retailer || null,
    currentPrice: data.currentPrice,
    currency: data.currency,
    category,
    originalPrice: originalPrice != null && !isNaN(originalPrice) ? originalPrice : null,
    dealInfo,
    position,
  };

  try {
    await prisma.$transaction(async (tx) => {
      let productId = existingProduct?.id ?? null;

      if (!productId) {
        const created = await tx.product.create({
          data: {
            title: data.title,
            description: data.description || null,
            canonicalUrl: url,
            normalizedUrl: url?.toLowerCase() ?? null,
            image: preparedImage,
            brand: data.brand || null,
            retailer: data.retailer || null,
            currentPrice: data.currentPrice,
            currency: data.currency,
            sku: data.sku || null,
            source: 'MANUAL',
          },
          select: { id: true },
        });
        productId = created.id;

        // Record initial price history if a price was provided
        if (data.currentPrice != null) {
          await tx.priceHistory.create({
            data: {
              productId,
              price: data.currentPrice,
              currency: data.currency,
            },
          });
        }
      }

      await tx.wishlistItem.create({ data: { ...itemData, productId } });
    });
  } catch (error) {
    // Only the canonical-URL race is recoverable; every other unique violation
    // (including ones added to this transaction later) must fail loudly.
    if (!url || !isUniqueViolationOn(error, 'canonicalUrl', 'products')) throw error;

    // A concurrent add created the shared Product for this URL first.
    const winner = await prisma.product.findUnique({
      where: { canonicalUrl: url },
      select: { id: true },
    });
    if (!winner) throw error;
    await prisma.wishlistItem.create({ data: { ...itemData, productId: winner.id } });
  }

  revalidatePath(`/wishlists/${wishlistId}`);
  revalidatePath('/dashboard');
  return { success: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Add Existing Product (from search/database)
// ─────────────────────────────────────────────────────────────────────────────

export async function addExistingProductAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const wishlistId = formData.get('wishlistId') as string;
  const productId = formData.get('productId') as string;

  if (!(await verifyOwnership(wishlistId, user.id))) {
    return { success: false, error: 'Wishlist not found.' };
  }

  // Get the product
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      title: true,
      description: true,
      canonicalUrl: true,
      image: true,
      brand: true,
      retailer: true,
      currentPrice: true,
      currency: true,
    },
  });

  if (!product) {
    return { success: false, error: 'Product not found.' };
  }

  const preparedImage = (await applyImagePreferences({ userId: user.id, image: product.image }))
    .image;

  // Duplicate check
  const existing = await prisma.wishlistItem.findFirst({
    where: { wishlistId, productId: product.id },
    select: { id: true, title: true },
  });

  if (existing) {
    return { success: false, error: `Already in this wishlist: "${existing.title}"` };
  }

  // Get next position
  const lastItem = await prisma.wishlistItem.findFirst({
    where: { wishlistId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  const position = (lastItem?.position ?? -1) + 1;

  await prisma.wishlistItem.create({
    data: {
      wishlistId,
      productId: product.id,
      title: product.title,
      description: product.description,
      url: product.canonicalUrl,
      image: preparedImage,
      brand: product.brand,
      retailer: product.retailer,
      currentPrice: product.currentPrice,
      currency: product.currency,
      position,
    },
  });

  revalidatePath(`/wishlists/${wishlistId}`);
  revalidatePath('/dashboard');
  return { success: true };
}
