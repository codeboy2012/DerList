import { revalidatePath } from 'next/cache';
import { apiJson, authenticateApiRequest, unauthorizedResponse } from '@/lib/api/tokens';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { parseHttpUrl, toSafeImageSrc } from '@/lib/security/url';
import { dispatchWebhookEvent } from '@/lib/webhooks';

export const dynamic = 'force-dynamic';

interface RouteProps {
  params: Promise<{ id: string }>;
}

const PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const DECISIONS = new Set(['UNDECIDED', 'BUY', 'WAIT', 'SKIP']);

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function price(value: unknown): number | null {
  if (value == null || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 100) / 100;
}

/** GET /api/v1/wishlists/:id/items — the collection's saved items. */
export async function GET(request: Request, { params }: RouteProps) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const { id: wishlistId } = await params;

  const wishlist = await prisma.wishlist.findFirst({
    where: { id: wishlistId, ownerId: user.id },
    select: { id: true },
  });
  if (!wishlist) return apiJson({ error: 'Collection not found.' }, 404);

  const items = await prisma.wishlistItem.findMany({
    where: { wishlistId },
    orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
    take: 500,
    select: {
      id: true,
      title: true,
      description: true,
      url: true,
      image: true,
      brand: true,
      model: true,
      condition: true,
      retailer: true,
      currentPrice: true,
      targetPrice: true,
      originalPrice: true,
      currency: true,
      priority: true,
      starPriority: true,
      quantity: true,
      purchased: true,
      purchasedAt: true,
      purchasePrice: true,
      purchaseRetailer: true,
      returnBy: true,
      warrantyUntil: true,
      decision: true,
      decisionNote: true,
      decidedAt: true,
      archived: true,
      notes: true,
      category: true,
      productId: true,
      position: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return apiJson({ data: items });
}

/** POST /api/v1/wishlists/:id/items — add one product by hand or link. */
export async function POST(request: Request, { params }: RouteProps) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const limit = checkRateLimit(`api:items:${user.id}`, 120, 60_000);
  if (!limit.allowed) {
    return apiJson({ error: 'Rate limit reached. Try again shortly.' }, 429);
  }

  const { id: wishlistId } = await params;

  const wishlist = await prisma.wishlist.findFirst({
    where: { id: wishlistId, ownerId: user.id, archived: false },
    select: { id: true },
  });
  if (!wishlist) return apiJson({ error: 'Collection not found.' }, 404);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return apiJson({ error: 'Send a JSON body.' }, 400);
  }

  const title = text(body.title, 200);
  if (!title) return apiJson({ error: 'title is required.' }, 400);

  const rawUrl = text(body.url, 2048);
  const url = rawUrl ? (parseHttpUrl(rawUrl)?.toString() ?? null) : null;
  if (rawUrl && !url) {
    return apiJson({ error: 'url must be an absolute http(s) URL.' }, 400);
  }

  const currencyRaw = (text(body.currency, 3) ?? 'USD').toUpperCase();
  const currency = /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : 'USD';
  const priorityRaw = (text(body.priority, 16) ?? 'MEDIUM').toUpperCase();
  const decisionRaw = (text(body.decision, 16) ?? 'UNDECIDED').toUpperCase();
  const quantityRaw = Number(body.quantity ?? 1);
  const quantity = Number.isInteger(quantityRaw) ? Math.min(999, Math.max(1, quantityRaw)) : 1;

  const lastItem = await prisma.wishlistItem.findFirst({
    where: { wishlistId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });

  const item = await prisma.wishlistItem.create({
    data: {
      wishlistId,
      title,
      description: text(body.description, 2000),
      url,
      image: toSafeImageSrc(text(body.image, 2048)),
      brand: text(body.brand, 100),
      model: text(body.model, 100),
      condition: text(body.condition, 100),
      retailer: text(body.retailer, 100),
      currentPrice: price(body.currentPrice),
      targetPrice: price(body.targetPrice),
      originalPrice: price(body.originalPrice),
      currency,
      priority: PRIORITIES.has(priorityRaw)
        ? (priorityRaw as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL')
        : 'MEDIUM',
      decision: DECISIONS.has(decisionRaw)
        ? (decisionRaw as 'UNDECIDED' | 'BUY' | 'WAIT' | 'SKIP')
        : 'UNDECIDED',
      quantity,
      notes: text(body.notes, 2000),
      category: text(body.category, 100),
      position: (lastItem?.position ?? -1) + 1,
    },
    select: { id: true, title: true, wishlistId: true },
  });

  revalidatePath(`/wishlists/${wishlistId}`);
  revalidatePath('/dashboard');

  void dispatchWebhookEvent(user.id, 'item.created', {
    itemId: item.id,
    wishlistId,
    title: item.title,
    url,
  });

  return apiJson({ data: item }, 201);
}
