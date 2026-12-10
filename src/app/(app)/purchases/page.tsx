import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ReceiptText, RotateCcw, Wallet } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate, formatPrice } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { PurchaseRow, type PurchaseRowData } from './PurchaseRow';

export const metadata: Metadata = {
  title: `Purchases — ${siteConfig.name}`,
};

function daysUntil(value: Date): number {
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetUtc = Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export default async function PurchasesPage() {
  const user = await requireUser();

  const items = await prisma.wishlistItem.findMany({
    where: {
      purchased: true,
      archived: false,
      wishlist: { ownerId: user.id },
    },
    select: {
      id: true,
      title: true,
      image: true,
      productId: true,
      currency: true,
      purchasePrice: true,
      purchaseRetailer: true,
      purchasedAt: true,
      returnBy: true,
      warrantyUntil: true,
      updatedAt: true,
      wishlist: { select: { id: true, title: true, icon: true } },
    },
  });

  // Newest purchase first; fall back to the last edit when the date is missing.
  const ordered = [...items].sort((a, b) => {
    const aTime = a.purchasedAt?.getTime() ?? 0;
    const bTime = b.purchasedAt?.getTime() ?? 0;
    if (aTime !== bTime) return bTime - aTime;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });

  const rows: PurchaseRowData[] = ordered.map((item) => ({
    id: item.id,
    title: item.title,
    image: item.image,
    productId: item.productId,
    currency: item.currency,
    purchasePrice: item.purchasePrice?.toString() ?? null,
    purchaseRetailer: item.purchaseRetailer,
    purchasedAt: item.purchasedAt?.toISOString() ?? null,
    returnBy: item.returnBy?.toISOString() ?? null,
    warrantyUntil: item.warrantyUntil?.toISOString() ?? null,
    wishlist: item.wishlist,
  }));

  // Never add unlike currencies together.
  const totals = new Map<string, number>();
  let priceNotRecorded = 0;
  for (const item of items) {
    if (item.purchasePrice == null) {
      priceNotRecorded += 1;
      continue;
    }
    const currency = item.currency || 'USD';
    totals.set(currency, (totals.get(currency) ?? 0) + Number(item.purchasePrice));
  }
  const totalLines = [...totals.entries()].sort((a, b) => b[1] - a[1]);

  const returnsDue = items
    .filter((item) => {
      if (!item.returnBy) return false;
      const days = daysUntil(item.returnBy);
      return days >= 0 && days <= 30;
    })
    .sort((a, b) => (a.returnBy?.getTime() ?? 0) - (b.returnBy?.getTime() ?? 0));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="h-8 w-8">
            <Link href="/dashboard" aria-label="Back to dashboard">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-foreground text-2xl font-semibold tracking-tight">Purchases</h1>
            <p className="text-muted-foreground mt-0.5 text-sm">
              What you actually bought, what you paid, and when it can go back.
            </p>
          </div>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link href="/wishlists">All collections</Link>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-start gap-3 p-5">
            <span className="bg-surface text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
              <ReceiptText className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Purchases
              </p>
              <p className="text-foreground mt-1 text-2xl font-semibold">{items.length}</p>
              {priceNotRecorded > 0 && (
                <p className="text-muted-foreground mt-0.5 text-[11px]">
                  {priceNotRecorded} without a recorded price
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start gap-3 p-5">
            <span className="bg-surface text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
              <Wallet className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Total spent
              </p>
              {totalLines.length === 0 ? (
                <p className="text-foreground mt-1 text-lg font-semibold">Not recorded</p>
              ) : (
                <div className="mt-1 flex flex-col gap-0.5">
                  {totalLines.map(([currency, amount]) => (
                    <p key={currency} className="text-foreground text-lg font-semibold">
                      {formatPrice(amount, { currency })}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start gap-3 p-5">
            <span className="bg-surface text-warning flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
              <RotateCcw className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                Returns due
              </p>
              <p className="text-foreground mt-1 text-2xl font-semibold">{returnsDue.length}</p>
              <p className="text-muted-foreground mt-0.5 text-[11px]">
                {returnsDue[0]?.returnBy
                  ? `Next: ${formatDate(returnsDue[0].returnBy, {
                      month: 'short',
                      day: 'numeric',
                    })}`
                  : 'In the next 30 days'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
            <ReceiptText className="text-muted-foreground/40 h-10 w-10" aria-hidden />
            <div className="flex flex-col gap-1">
              <p className="text-foreground text-sm font-medium">No purchases yet</p>
              <p className="text-muted-foreground max-w-sm text-xs">
                Mark an item as bought in a collection. It will appear here with its real price,
                return date and warranty.
              </p>
            </div>
            <Button asChild size="sm">
              <Link href="/wishlists">Open collections</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((row) => (
            <PurchaseRow key={row.id} item={row} />
          ))}
        </div>
      )}
    </div>
  );
}
