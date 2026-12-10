import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Scale } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { buildComparison, MAX_COMPARE_ITEMS, type ComparisonSource } from '@/lib/compare';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { CompareTable } from './CompareTable';

export const metadata: Metadata = {
  title: `Compare products — ${siteConfig.name}`,
};

interface ComparePageProps {
  searchParams: Promise<{ ids?: string | string[] }>;
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const user = await requireUser();
  const params = await searchParams;

  const rawIds = Array.isArray(params.ids) ? params.ids.join(',') : (params.ids ?? '');
  const ids = [
    ...new Set(
      rawIds
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    ),
  ].slice(0, MAX_COMPARE_ITEMS);

  // A comparison needs at least two products. Skip the database when the URL
  // does not ask for one.
  const items =
    ids.length < 2
      ? []
      : await prisma.wishlistItem.findMany({
          where: {
            id: { in: ids },
            archived: false,
            wishlist: { ownerId: user.id },
          },
          include: {
            wishlist: { select: { id: true, title: true, icon: true } },
            product: {
              select: {
                id: true,
                image: true,
                currentPrice: true,
                specifications: true,
              },
            },
          },
        });

  // Keep the order from the URL, not the database order.
  const byId = new Map(items.map((item) => [item.id, item]));
  const ordered = ids.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });

  const sources: ComparisonSource[] = ordered.map((item) => ({
    id: item.id,
    title: item.title,
    image: item.image,
    currentPrice: item.currentPrice?.toString() ?? null,
    targetPrice: item.targetPrice?.toString() ?? null,
    currency: item.currency,
    retailer: item.retailer,
    brand: item.brand,
    model: item.model,
    condition: item.condition,
    availability: item.availability,
    priority: item.priority,
    decision: item.decision,
    quantity: item.quantity,
    notes: item.notes,
    url: item.url,
    metadata: item.metadata,
    productId: item.productId,
    product: item.product
      ? {
          id: item.product.id,
          image: item.product.image,
          currentPrice: item.product.currentPrice?.toString() ?? null,
          specifications: item.product.specifications,
        }
      : null,
    wishlist: {
      id: item.wishlist.id,
      title: item.wishlist.title,
      icon: item.wishlist.icon,
    },
  }));

  const model = buildComparison(sources);
  const backHref = model.singleCollection
    ? `/wishlists/${model.singleCollection.id}`
    : '/wishlists';
  const backLabel = model.singleCollection ? 'Back to collection' : 'Back to collections';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start gap-3">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8 shrink-0">
          <Link href={backHref} aria-label={backLabel}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-foreground text-xl font-semibold">Compare products</h1>
            {model.items.length > 0 && (
              <Badge variant="secondary">
                {model.items.length} {model.items.length === 1 ? 'product' : 'products'}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Prices, specifications and your own notes, side by side.
            {model.singleCollection ? ` From ${model.singleCollection.title}.` : ''}
          </p>
        </div>
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link href={backHref}>{backLabel}</Link>
        </Button>
      </div>

      {model.items.length < 2 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
            <Scale className="text-muted-foreground/40 h-10 w-10" aria-hidden />
            <div className="flex flex-col gap-1">
              <p className="text-foreground text-sm font-medium">Choose two to four products</p>
              <p className="text-muted-foreground max-w-md text-xs leading-relaxed">
                {ids.length < 2
                  ? 'Open a collection, choose Compare, then tick the products you want to see side by side.'
                  : 'These products are not available to compare. They may be archived, deleted, or saved in another account.'}
              </p>
            </div>
            <Button asChild size="sm">
              <Link href="/wishlists">Browse collections</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <CompareTable items={model.items} rows={model.rows} />
          </Card>
          <p className="text-muted-foreground text-[11px] leading-relaxed">
            Unknown values show as “—”. Rows with a dot differ between the selected products.
            Specifications come from the data saved on each product.
          </p>
        </>
      )}
    </div>
  );
}
