import { apiJson, authenticateApiRequest, unauthorizedResponse } from '@/lib/api/tokens';
import { prisma } from '@/lib/prisma';
import { parseStoredSellers } from '@/lib/products/sellers';

export const dynamic = 'force-dynamic';

interface RouteProps {
  params: Promise<{ id: string }>;
}

/** GET /api/v1/products/:id — a product the account tracks. */
export async function GET(request: Request, { params }: RouteProps) {
  const user = await authenticateApiRequest(request);
  if (!user) return unauthorizedResponse();

  const { id } = await params;

  const product = await prisma.product.findFirst({
    where: {
      id,
      wishlistItems: { some: { wishlist: { ownerId: user.id }, archived: false } },
    },
    select: {
      id: true,
      title: true,
      description: true,
      brand: true,
      sku: true,
      mpn: true,
      gtin: true,
      canonicalUrl: true,
      retailer: true,
      image: true,
      currentPrice: true,
      currency: true,
      inStock: true,
      availability: true,
      specifications: true,
      lastFetchedAt: true,
      createdAt: true,
      updatedAt: true,
      wishlistItems: {
        where: { wishlist: { ownerId: user.id } },
        select: { metadata: true },
      },
      priceHistory: {
        orderBy: { recordedAt: 'desc' },
        take: 50,
        select: { price: true, currency: true, recordedAt: true, availability: true },
      },
    },
  });

  if (!product) return apiJson({ error: 'Product not found.' }, 404);

  let specifications: unknown = null;
  if (product.specifications) {
    try {
      specifications = JSON.parse(product.specifications);
    } catch {
      specifications = product.specifications;
    }
  }

  const { wishlistItems, ...productData } = product;
  const sellerNames = new Set<string>();
  for (const item of wishlistItems) {
    for (const seller of parseStoredSellers(item.metadata)) {
      if (seller.name) sellerNames.add(seller.name.toLowerCase());
    }
  }

  return apiJson({
    data: {
      ...productData,
      specifications,
      priceHistory: product.priceHistory,
      sellers: sellerNames.size,
    },
  });
}
