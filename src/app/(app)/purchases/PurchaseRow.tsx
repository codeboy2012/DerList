'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Pencil, ReceiptText, RotateCcw, ShieldCheck, Store } from 'lucide-react';
import { formatDate, formatPrice } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { PurchaseDetailsForm } from './PurchaseDetailsForm';

export interface PurchaseRowData {
  id: string;
  title: string;
  image: string | null;
  productId: string | null;
  currency: string;
  purchasePrice: string | null;
  purchaseRetailer: string | null;
  purchasedAt: string | null;
  returnBy: string | null;
  warrantyUntil: string | null;
  wishlist: { id: string; title: string; icon: string | null };
}

/** Whole days from today to a `YYYY-MM-DD` or ISO date. */
function daysUntil(value: string): number {
  const target = new Date(value);
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export function PurchaseRow({ item }: { item: PurchaseRowData }) {
  const [editing, setEditing] = useState(false);
  const router = useRouter();

  const paid = item.purchasePrice != null ? Number(item.purchasePrice) : null;
  const returnDays = item.returnBy ? daysUntil(item.returnBy) : null;
  const returnVariant =
    returnDays == null
      ? 'secondary'
      : returnDays < 0
        ? 'danger'
        : returnDays <= 30
          ? 'warning'
          : 'secondary';
  const returnLabel =
    returnDays == null
      ? null
      : returnDays < 0
        ? `Return window closed`
        : returnDays === 0
          ? `Return due today`
          : `Return in ${returnDays} days`;

  return (
    <>
      <article className="border-border bg-card flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-md bg-white/[0.03] p-2">
          {item.image ? (
            <img
              src={item.image}
              alt=""
              data-product-image
              loading="lazy"
              className="h-full w-full object-contain"
            />
          ) : (
            <ReceiptText className="text-muted/20 h-7 w-7" aria-hidden />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-foreground line-clamp-2 text-sm font-semibold sm:text-base">
              {item.productId ? (
                <Link
                  href={`/products/${item.productId}`}
                  className="hover:text-accent focus-visible:ring-ring rounded-sm transition-colors hover:underline focus-visible:ring-2 focus-visible:outline-none"
                >
                  {item.title}
                </Link>
              ) : (
                item.title
              )}
            </h2>
            <span className="text-foreground shrink-0 text-sm font-semibold">
              {paid != null ? formatPrice(paid, { currency: item.currency }) : 'Price not recorded'}
            </span>
          </div>

          <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <Link
              href={`/wishlists/${item.wishlist.id}`}
              className="hover:text-foreground truncate transition-colors"
            >
              {item.wishlist.icon ?? '📋'} {item.wishlist.title}
            </Link>
            <span>
              Bought{' '}
              {item.purchasedAt
                ? formatDate(item.purchasedAt, { month: 'short', day: 'numeric', year: 'numeric' })
                : 'date not recorded'}
            </span>
            {item.purchaseRetailer && (
              <span className="inline-flex items-center gap-1">
                <Store className="h-3 w-3" aria-hidden />
                {item.purchaseRetailer}
              </span>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {item.returnBy && (
              <Badge variant={returnVariant} title={`Return by ${formatDate(item.returnBy)}`}>
                <RotateCcw className="h-3 w-3" aria-hidden />
                {returnLabel}
              </Badge>
            )}
            {item.warrantyUntil && (
              <span className="text-muted-foreground inline-flex items-center gap-1 text-[11px]">
                <ShieldCheck className="h-3 w-3" aria-hidden />
                Warranty to {formatDate(item.warrantyUntil)}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit
          </Button>
          {item.productId && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/products/${item.productId}`}>Product View</Link>
            </Button>
          )}
        </div>
      </article>

      <PurchaseDetailsForm
        open={editing}
        onClose={() => setEditing(false)}
        item={{
          id: item.id,
          title: item.title,
          purchasePrice: item.purchasePrice,
          purchaseRetailer: item.purchaseRetailer,
          purchasedAt: item.purchasedAt,
          returnBy: item.returnBy,
          warrantyUntil: item.warrantyUntil,
        }}
        onSaved={() => {
          setEditing(false);
          router.refresh();
        }}
      />
    </>
  );
}
