'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  ExternalLink,
  Image as ImageIcon,
  Store,
  Tag,
  TrendingDown,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type { ProductMatchConfirmation } from '@/lib/products/lookup-types';
import { parseHttpUrl, toSafeImageSrc } from '@/lib/security/url';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { ProductEditorData } from './ProductEditorDrawer';
import { ProductMatchNotice } from './ProductMatchNotice';

/**
 * Live preview of the DerList Product View while the editor is open.
 * It uses the unsaved form state so edits are visible before saving.
 */
export function ProductEditorPreview({
  data,
  match,
  productId,
}: {
  data: ProductEditorData;
  match: ProductMatchConfirmation | null;
  productId: string | null;
}) {
  const currency = /^[a-z]{3}$/i.test(data.currency) ? data.currency.toUpperCase() : 'USD';
  const images = data.images.map((image) => toSafeImageSrc(image)).filter(Boolean) as string[];
  const primaryIndex = Math.min(
    Math.max(data.primaryImageIndex, 0),
    Math.max(images.length - 1, 0)
  );
  const image = images[primaryIndex] ?? null;
  const gallery = images.filter((_, index) => index !== primaryIndex).slice(0, 5);
  const currentPrice = money(data.currentPrice, currency);
  const originalPrice = money(data.originalPrice, currency);
  const currentValue = numberValue(data.currentPrice);
  const originalValue = numberValue(data.originalPrice);
  const discount =
    currentValue != null && originalValue != null && originalValue > currentValue
      ? Math.round((1 - currentValue / originalValue) * 100)
      : null;
  const sellers = [...data.sellers].sort((a, b) => {
    if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
    const aPrice = numberValue(a.price);
    const bPrice = numberValue(b.price);
    if (aPrice != null && bPrice != null) return aPrice - bPrice;
    if (aPrice != null) return -1;
    if (bPrice != null) return 1;
    return a.name.localeCompare(b.name);
  });
  const preferred = sellers.find((seller) => seller.isPreferred) ?? sellers[0] ?? null;
  const retailer = preferred?.name || null;
  const domain = parseHttpUrl(data.url)?.hostname.replace(/^www\./, '') ?? null;
  const specs = data.specs.filter((spec) => spec.key.trim() || spec.value.trim());
  const history = data.priceHistory.filter((point) => Number.isFinite(point.price));
  const lowestHistory =
    history.length > 0 ? Math.min(...history.map((point) => point.price)) : null;

  return (
    <div className="bg-surface/20 flex min-h-full flex-col">
      <div className="border-border bg-card/95 sticky top-0 z-10 border-b px-4 py-3 backdrop-blur-sm sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Product View</h2>
              <Badge variant="secondary" className="text-[9px]">
                Live preview
              </Badge>
            </div>
            <p className="text-muted-foreground mt-0.5 text-[11px]">
              This is how the saved product will look.
            </p>
          </div>
          {productId && (
            <Button asChild variant="secondary" size="sm" className="h-8 gap-1.5 text-xs">
              <Link href={`/products/${productId}`} target="_blank" rel="noreferrer">
                Open page
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        {match && <ProductMatchNotice match={match} compact />}

        <section className="border-border bg-card overflow-hidden rounded-xl border">
          <div className="from-card-hover/70 flex h-56 items-center justify-center bg-gradient-to-br to-transparent p-5 sm:h-64">
            {image ? (
              <img
                src={image}
                alt={data.title || 'Product'}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-center">
                <ImageIcon className="text-muted-foreground/30 h-10 w-10" aria-hidden />
                <span className="text-muted-foreground text-xs">No product image yet</span>
              </div>
            )}
          </div>

          {gallery.length > 0 && (
            <div className="border-border flex gap-2 overflow-x-auto border-t px-4 py-3">
              {gallery.map((galleryImage, index) => (
                <span
                  key={`${galleryImage}-${index}`}
                  className="border-border bg-surface flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border"
                >
                  <img src={galleryImage} alt="" className="h-full w-full object-cover" />
                </span>
              ))}
            </div>
          )}

          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              {data.brand && (
                <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
                  <Tag className="h-3 w-3" aria-hidden />
                  {data.brand}
                </span>
              )}
              {retailer && (
                <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
                  <Store className="h-3 w-3" aria-hidden />
                  {retailer}
                </span>
              )}
            </div>

            <h3 className="text-lg leading-snug font-semibold">
              {data.title.trim() || 'Untitled product'}
            </h3>

            <div className="flex flex-wrap items-baseline gap-2">
              {currentPrice ? (
                <span className="text-2xl font-bold tracking-tight">{currentPrice}</span>
              ) : (
                <span className="text-muted-foreground text-sm">No price</span>
              )}
              {originalPrice && originalValue != null && currentValue != null && (
                <span className="text-muted-foreground text-sm line-through">{originalPrice}</span>
              )}
              {discount != null && discount > 0 && (
                <Badge variant="success" className="text-[9px]">
                  {discount}% off
                </Badge>
              )}
            </div>

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
              {preferred?.availability && <span>{preferred.availability}</span>}
              {data.rating != null && data.rating > 0 && (
                <span>
                  {data.rating.toFixed(1)} / 5
                  {data.reviewCount != null ? ` · ${data.reviewCount} reviews` : ''}
                </span>
              )}
              {domain && <span>{domain}</span>}
            </div>

            {parseHttpUrl(data.url) && (
              <a
                href={parseHttpUrl(data.url)!.toString()}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-text inline-flex items-center gap-1.5 text-xs hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                View on {retailer ?? domain ?? 'retailer'}
              </a>
            )}
          </div>
        </section>

        <section className="border-border bg-card overflow-hidden rounded-xl border">
          <div className="border-border flex items-center gap-2 border-b px-4 py-3">
            <Store className="text-accent-text h-4 w-4" aria-hidden />
            <h3 className="text-sm font-semibold">All sellers</h3>
            <Badge variant="secondary" className="ml-auto text-[9px]">
              {sellers.length}
            </Badge>
          </div>

          {sellers.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <p className="text-muted-foreground text-xs">
                No sellers yet. Use Fetch All Info to add every store that sells this product.
              </p>
            </div>
          ) : (
            <div className="divide-border divide-y">
              {sellers.map((seller, index) => {
                const sellerPrice = money(seller.price, currency);
                const href = parseHttpUrl(seller.url)?.toString() ?? null;
                const logo = toSafeImageSrc(seller.logo);

                return (
                  <div
                    key={`${seller.id}-${index}`}
                    className="flex items-center gap-2.5 px-4 py-3"
                  >
                    <div className="bg-surface border-border flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border">
                      {logo ? (
                        <img src={logo} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <Store className="text-muted-foreground h-3.5 w-3.5" aria-hidden />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-medium">{seller.name}</span>
                        {seller.isPreferred && (
                          <Badge variant="accent" className="text-[8px]">
                            Preferred
                          </Badge>
                        )}
                      </div>
                      <p className="text-muted-foreground truncate text-[10px]">
                        {[seller.availability, seller.shipping && `Shipping: ${seller.shipping}`]
                          .filter(Boolean)
                          .join(' · ') || 'Seller details'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          'text-xs font-semibold',
                          sellerPrice ? 'text-foreground' : 'text-muted-foreground'
                        )}
                      >
                        {sellerPrice ?? 'No price'}
                      </span>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${seller.name}`}
                          className="text-accent-text hover:bg-accent/10 rounded-md p-1"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {specs.length > 0 && (
          <section className="border-border bg-card rounded-xl border p-4">
            <h3 className="mb-3 text-sm font-semibold">Specifications</h3>
            <dl className="grid gap-2.5 sm:grid-cols-2">
              {specs.slice(0, 10).map((spec) => (
                <div key={spec.id} className="min-w-0">
                  <dt className="text-muted-foreground truncate text-[10px] font-medium">
                    {spec.key || 'Detail'}
                  </dt>
                  <dd className="text-xs">
                    {spec.value}
                    {spec.unit ? ` ${spec.unit}` : ''}
                  </dd>
                </div>
              ))}
            </dl>
            {specs.length > 10 && (
              <p className="text-muted-foreground mt-3 text-[11px]">
                +{specs.length - 10} more specifications
              </p>
            )}
          </section>
        )}

        {data.description.trim() && (
          <section className="border-border bg-card rounded-xl border p-4">
            <h3 className="mb-2 text-sm font-semibold">Description</h3>
            <p className="text-muted-foreground line-clamp-5 text-xs leading-relaxed">
              {data.description}
            </p>
          </section>
        )}

        {history.length > 0 && (
          <section className="border-border bg-card flex items-center gap-3 rounded-xl border p-4">
            <div className="bg-success/10 flex h-9 w-9 items-center justify-center rounded-lg">
              <TrendingDown className="text-success h-4 w-4" aria-hidden />
            </div>
            <div>
              <p className="text-muted-foreground text-[10px] font-semibold tracking-wide">
                Price history
              </p>
              <p className="text-xs">
                {history.length} {history.length === 1 ? 'price' : 'prices'} recorded
                {lowestHistory != null ? ` · low ${money(String(lowestHistory), currency)}` : ''}
              </p>
            </div>
          </section>
        )}

        <p className="text-muted-foreground px-1 pt-1 text-center text-[10px]">
          Preview uses unsaved changes.
        </p>
      </div>
    </div>
  );
}

function numberValue(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function money(value: string, currency: string): string | null {
  const parsed = numberValue(value);
  if (parsed == null) return null;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(parsed);
  } catch {
    return `${currency} ${parsed.toFixed(2)}`;
  }
}
