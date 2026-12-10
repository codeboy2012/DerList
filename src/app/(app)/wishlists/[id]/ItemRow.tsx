'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Copy,
  Package,
  Pencil,
  Target,
} from 'lucide-react';
import { formatDate, formatPrice } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { WishlistPriority } from '@/components/ui/WishlistPriority';
import { ProductEditorDrawer } from '@/components/product/ProductEditorDrawer';
import { ProductPrice } from '@/components/product/ProductPrice';
import { archiveItemAction } from './bulk-actions';
import { togglePurchasedAction } from './item-actions';
import { ItemDetailsDialog } from './ItemDetailsDialog';
import { updateStarPriorityAction } from './priority-action';

/** A price works whether it arrives as a string, number or Prisma Decimal. */
export type DisplayPrice = string | number | { toString(): string } | null;

function toPriceNumber(value: DisplayPrice): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value.toString());
  return Number.isFinite(parsed) ? parsed : null;
}

/** Turn a date or ISO string into the `YYYY-MM-DD` a date input wants. */
function toDateInputValue(value: string | Date | null): string | null {
  if (!value) return null;
  const iso = typeof value === 'string' ? value : value.toISOString();
  return iso.slice(0, 10);
}

const decisionStyles: Record<string, { label: string; className: string }> = {
  BUY: { label: 'Buy', className: 'border-success/30 bg-success/10 text-success' },
  WAIT: { label: 'Wait', className: 'border-warning/30 bg-warning/10 text-warning' },
  SKIP: { label: 'Skip', className: 'border-danger/30 bg-danger/10 text-danger' },
};

export interface WishlistItemData {
  id: string;
  productId: string | null;
  title: string;
  description: string | null;
  url: string | null;
  image: string | null;
  brand: string | null;
  model: string | null;
  condition: string | null;
  availability: string | null;
  retailer: string | null;
  currentPrice: string | null;
  targetPrice: string | null;
  originalPrice: string | null;
  dealInfo: string | null;
  currency: string;
  priority: string;
  starPriority: number;
  quantity: number;
  purchased: boolean;
  purchasedAt: string | null;
  purchasePrice: DisplayPrice;
  purchaseRetailer: string | null;
  returnBy: string | Date | null;
  warrantyUntil: string | Date | null;
  decision: string;
  decisionNote: string | null;
  notes: string | null;
  category: string | null;
}

interface ItemRowProps {
  item: WishlistItemData;
  wishlistId: string;
  /** Other collections owned by the user, for moving this item. */
  collections?: Array<{ id: string; title: string }>;
  /** Show a selection checkbox for bulk actions. */
  selectable?: boolean;
  selected?: boolean;
  onSelectChange?: (selected: boolean) => void;
}

// Retailer badge colors
const retailerStyles: Record<string, string> = {
  amazon: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  'best buy': 'bg-blue-600/10 text-blue-400 border-blue-600/20',
  walmart: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  newegg: 'bg-orange-600/10 text-orange-500 border-orange-600/20',
  target: 'bg-red-500/10 text-red-400 border-red-500/20',
  ebay: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  etsy: 'bg-orange-400/10 text-orange-300 border-orange-400/20',
  apple: 'bg-gray-400/10 text-gray-300 border-gray-400/20',
  steam: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  'b&h photo': 'bg-gray-500/10 text-gray-300 border-gray-500/20',
  'micro center': 'bg-red-600/10 text-red-400 border-red-600/20',
};

function getRetailerStyle(retailer: string | null): string {
  if (!retailer) return 'bg-surface text-muted-foreground border-border';
  const key = retailer
    .toLowerCase()
    .replace(/\s*(us|uk|de|ca)$/i, '')
    .trim();
  return retailerStyles[key] ?? 'bg-surface text-muted-foreground border-border';
}

export function ItemRow({
  item,
  wishlistId,
  collections = [],
  selectable = false,
  selected = false,
  onSelectChange,
}: ItemRowProps) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const router = useRouter();

  const price = item.currentPrice != null ? Number(item.currentPrice) : null;
  const targetPrice = item.targetPrice != null ? Number(item.targetPrice) : null;
  const targetReached = price != null && targetPrice != null && price <= targetPrice;
  const paidPrice = toPriceNumber(item.purchasePrice);
  const returnDate = toDateInputValue(item.returnBy);
  const decision = decisionStyles[item.decision];

  const handleCopy = async () => {
    if (!item.url) return;
    await navigator.clipboard.writeText(item.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const refresh = () => router.refresh();

  return (
    <div className="flex flex-col gap-2">
      <article
        className={`group relative overflow-hidden rounded-lg border transition-all duration-300 ${
          item.purchased
            ? 'border-border/40 bg-card/50 opacity-75'
            : 'border-border bg-card hover:border-border-hover hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/10'
        }`}
      >
        <div className="flex gap-0">
          {/* Selection */}
          {selectable && (
            <div className="flex items-start pt-4 pl-3 sm:pt-5">
              <Checkbox
                checked={selected}
                onChange={(event) => onSelectChange?.(event.target.checked)}
                aria-label={`Select ${item.title}`}
                className="shrink-0"
              />
            </div>
          )}

          {/* Image section */}
          <div className="relative w-24 shrink-0 sm:w-36">
            {item.image ? (
              <div className="flex h-full min-h-[120px] items-center justify-center bg-white/[0.03] p-3">
                <img
                  src={item.image}
                  alt=""
                  data-product-image
                  className="h-full max-h-28 w-full object-contain sm:max-h-32"
                  loading="lazy"
                />
              </div>
            ) : (
              <div className="bg-surface flex h-full min-h-[120px] items-center justify-center">
                <Package className="text-muted/20 h-10 w-10" />
              </div>
            )}
            {/* Purchased overlay */}
            {item.purchased && (
              <div className="bg-background/50 absolute inset-0 flex items-center justify-center backdrop-blur-[2px]">
                <CheckCircle2 className="text-success h-8 w-8" />
              </div>
            )}
          </div>

          {/* Content */}
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4 sm:p-5">
            {/* Top row: title + price */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 overflow-hidden">
                <h3
                  className={`line-clamp-2 text-sm leading-snug font-semibold sm:text-base 2xl:max-w-3xl ${
                    item.purchased ? 'text-muted-foreground line-through' : 'text-foreground'
                  }`}
                >
                  {item.productId ? (
                    <Link
                      href={`/products/${item.productId}`}
                      className="focus-visible:ring-ring hover:text-accent rounded-sm transition-colors hover:underline focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </h3>

                {/* Meta: brand, model, retailer, condition, availability */}
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {item.retailer && (
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] leading-none font-medium ${getRetailerStyle(item.retailer)}`}
                    >
                      {item.retailer}
                    </span>
                  )}
                  {item.brand && (
                    <span className="text-muted-foreground text-[11px]">{item.brand}</span>
                  )}
                  {item.model && (
                    <span className="text-muted-foreground/80 text-[11px]">{item.model}</span>
                  )}
                  {item.condition && (
                    <span className="border-border bg-surface text-muted-foreground inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] leading-none font-medium">
                      {item.condition}
                    </span>
                  )}
                  {/* Re-key on the stored priority so a bulk change refreshes the
                      row's local optimistic value. */}
                  <InlineStarPriority
                    key={`${item.id}:${item.starPriority}`}
                    item={item}
                    wishlistId={wishlistId}
                  />
                  {item.quantity > 1 && (
                    <span className="bg-surface text-muted-foreground rounded px-1.5 py-0.5 text-[10px] font-medium">
                      ×{item.quantity}
                    </span>
                  )}
                  {item.category && (
                    <span className="text-muted-foreground/70 text-[10px]">{item.category}</span>
                  )}
                  {decision && (
                    <span
                      title={item.decisionNote ?? undefined}
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] leading-none font-medium ${decision.className}`}
                    >
                      {decision.label}
                    </span>
                  )}
                </div>

                {item.availability && (
                  <p className="text-muted-foreground mt-1 text-[10px]">
                    Availability: {item.availability}
                  </p>
                )}
              </div>

              {/* Price */}
              <div className="flex flex-col items-end gap-1">
                {price != null && (
                  <ProductPrice
                    price={price}
                    originalPrice={
                      item.originalPrice != null ? Number(item.originalPrice) : undefined
                    }
                    currency={item.currency}
                    dealInfo={item.dealInfo}
                    purchased={item.purchased}
                    size="md"
                  />
                )}
                {targetPrice != null && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                      targetReached
                        ? 'bg-success/10 text-success'
                        : 'bg-surface text-muted-foreground'
                    }`}
                    data-price
                    title={`Target price: ${targetPrice} ${item.currency}`}
                  >
                    <Target className="h-3 w-3" aria-hidden />
                    {targetPrice.toFixed(2)} {item.currency}
                    {targetReached ? ' reached' : ''}
                  </span>
                )}
                {item.purchased && paidPrice != null && (
                  <span className="text-muted-foreground text-right text-[10px]">
                    Paid {formatPrice(paidPrice, { currency: item.currency })}
                    {item.purchaseRetailer ? ` · ${item.purchaseRetailer}` : ''}
                  </span>
                )}
                {item.purchased && returnDate && (
                  <span className="text-muted-foreground text-right text-[10px]">
                    Return by{' '}
                    {formatDate(returnDate, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                )}
              </div>
            </div>

            {/* Notes — expandable */}
            {item.notes && <ItemNotes notes={item.notes} />}

            {/* Actions row */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Purchased toggle */}
              <form action={togglePurchasedAction}>
                <input type="hidden" name="itemId" value={item.id} />
                <input type="hidden" name="wishlistId" value={wishlistId} />
                <Button
                  type="submit"
                  variant={item.purchased ? 'secondary' : 'outline'}
                  size="sm"
                  className="h-7 gap-1.5 rounded-lg text-[11px]"
                >
                  {item.purchased ? (
                    <>
                      <CheckCircle2 className="text-success h-3 w-3" /> Purchased
                    </>
                  ) : (
                    <>
                      <Circle className="h-3 w-3" /> Mark Bought
                    </>
                  )}
                </Button>
              </form>

              {/* DerList product page */}
              {item.productId && (
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 rounded-lg text-[11px]"
                >
                  <Link
                    href={`/products/${item.productId}`}
                    aria-label={`Product View for ${item.title}`}
                  >
                    <Package className="h-3 w-3" /> Product View
                  </Link>
                </Button>
              )}

              {/* Copy */}
              {item.url && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 rounded-lg text-[11px]"
                  onClick={handleCopy}
                >
                  {copied ? (
                    <Check className="text-success h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              )}

              {/* Edit personal details */}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 rounded-lg text-[11px]"
                onClick={() => setDetailsOpen(true)}
              >
                <Pencil className="h-3 w-3" /> Edit
              </Button>

              {/* Archive — reversible, so no confirmation is required */}
              <form action={archiveItemAction} className="ml-auto">
                <input type="hidden" name="itemId" value={item.id} />
                <input type="hidden" name="wishlistId" value={wishlistId} />
                <Button
                  type="submit"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground h-7 gap-1.5 rounded-lg text-[11px]"
                >
                  <Archive className="h-3 w-3" /> Archive
                </Button>
              </form>
            </div>
          </div>
        </div>
      </article>

      {/* Personal details dialog */}
      <ItemDetailsDialog
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        item={{
          id: item.id,
          title: item.title,
          description: item.description,
          brand: item.brand,
          model: item.model,
          category: item.category ?? null,
          condition: item.condition,
          availability: item.availability,
          currentPrice: item.currentPrice,
          targetPrice: item.targetPrice,
          currency: item.currency,
          quantity: item.quantity,
          priority: item.priority,
          notes: item.notes,
          decision: item.decision,
          decisionNote: item.decisionNote,
          purchasePrice: paidPrice != null ? String(paidPrice) : null,
          purchaseRetailer: item.purchaseRetailer,
          returnBy: returnDate,
          warrantyUntil: toDateInputValue(item.warrantyUntil),
        }}
        wishlistId={wishlistId}
        collections={
          collections.length > 0 ? collections : [{ id: wishlistId, title: 'This wishlist' }]
        }
        onSaved={() => {
          setDetailsOpen(false);
          refresh();
        }}
        onOpenAdvanced={() => {
          setDetailsOpen(false);
          setEditing(true);
        }}
      />

      {/* Advanced product editor (imported product data) */}
      <ProductEditorDrawer
        open={editing}
        onClose={() => setEditing(false)}
        item={item}
        wishlistId={wishlistId}
        onSave={() => {
          setEditing(false);
          refresh();
        }}
        onDelete={() => {
          setEditing(false);
          refresh();
        }}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function InlineStarPriority({
  item,
  wishlistId,
}: {
  item: ItemRowProps['item'];
  wishlistId: string;
}) {
  const [optimistic, setOptimistic] = useState(item.starPriority);

  const handleChange = async (newValue: number) => {
    setOptimistic(newValue); // Optimistic update
    const fd = new FormData();
    fd.set('itemId', item.id);
    fd.set('wishlistId', wishlistId);
    fd.set('starPriority', String(newValue));
    await updateStarPriorityAction(fd);
  };

  return <WishlistPriority value={optimistic} onChange={handleChange} showLabel size="sm" />;
}

function ItemNotes({ notes }: { notes: string }) {
  const isLong = notes.length > 80;

  if (!isLong) {
    return <p className="text-muted-foreground text-[11px] italic">{notes}</p>;
  }

  return (
    <details className="group">
      <summary className="text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-1 text-[11px] transition-colors">
        <ChevronRight className="h-3 w-3 transition-transform duration-150 group-open:rotate-90" />
        <span className="italic">{notes.slice(0, 60)}...</span>
      </summary>
      <div className="border-border/50 bg-surface/50 text-muted-foreground mt-1.5 rounded-lg border p-2.5 text-[11px] leading-relaxed whitespace-pre-wrap">
        {notes}
      </div>
    </details>
  );
}
