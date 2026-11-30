import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Gift, Lock, Package } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { siteConfig } from '@/lib/site-config';
import { getSharedWishlistForMember, type SharedWishlistView } from '@/lib/wishlists/sharing';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export const metadata: Metadata = {
  title: `Shared wishlist — ${siteConfig.name}`,
};

interface PageProps {
  params: Promise<{ id: string }>;
}

function formatPrice(item: SharedWishlistView['items'][number]): string | null {
  if (item.currentPrice == null) return null;
  const amount = Number(item.currentPrice);
  if (!Number.isFinite(amount)) return null;
  return `${amount.toFixed(2)} ${item.currency}`;
}

export default async function SharedWishlistPage({ params }: PageProps) {
  const user = await requireUser();
  const { id } = await params;
  const wishlist = await getSharedWishlistForMember(id, user.id);

  if (!wishlist) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="h-8 w-8">
            <Link href="/wishlists?filter=shared" aria-label="Back to shared wishlists">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <span
            className="bg-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg"
            style={
              wishlist.color
                ? { backgroundColor: `${wishlist.color}20`, color: wishlist.color }
                : undefined
            }
          >
            {wishlist.icon || '📋'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-foreground truncate text-xl font-semibold">{wishlist.title}</h1>
              <Badge variant="accent">Shared with you</Badge>
            </div>
            {wishlist.description && (
              <p className="text-muted-foreground truncate text-sm">{wishlist.description}</p>
            )}
          </div>
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span>
            Shared by {wishlist.owner.displayName} (@{wishlist.owner.username})
          </span>
          <span className="flex items-center gap-1">
            <Package className="h-3 w-3" aria-hidden />
            {wishlist.items.length} {wishlist.items.length === 1 ? 'item' : 'items'}
          </span>
          <span>Updated {formatDate(wishlist.updatedAt)}</span>
          <span className="flex items-center gap-1">
            <Lock className="h-3 w-3" aria-hidden />
            View only
          </span>
        </div>

        {wishlist.notice && (
          <p className="border-border bg-surface text-muted-foreground rounded-lg border px-3 py-2 text-xs">
            {wishlist.notice}
          </p>
        )}
      </div>

      {wishlist.items.length === 0 ? (
        <div className="border-border bg-surface flex flex-col items-center gap-3 rounded-md border px-4 py-16 text-center">
          <Gift className="text-muted-foreground/40 h-10 w-10" aria-hidden />
          <p className="text-muted-foreground text-sm">This shared list is empty right now.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {wishlist.items.map((item) => {
            const price = formatPrice(item);
            const subtitle = [item.brand, item.retailer, item.category].filter(Boolean).join(' · ');
            // Uploaded images require a signed-in owner, so only retailer
            // images are shown in the shared read-only view.
            const image = item.image?.startsWith('/uploads/') ? null : item.image;

            return (
              <li
                key={item.id}
                className="border-border bg-surface flex items-center gap-4 rounded-md border p-3 sm:p-4"
              >
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- shared view renders arbitrary retailer images without the Next image proxy.
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="bg-background h-16 w-16 shrink-0 rounded-lg object-contain"
                  />
                ) : (
                  <div className="bg-background h-16 w-16 shrink-0 rounded-lg" aria-hidden />
                )}

                <div className="min-w-0 flex-1">
                  <h2 className="text-foreground truncate text-sm font-medium">{item.title}</h2>
                  {subtitle && <p className="text-muted-foreground truncate text-xs">{subtitle}</p>}
                  {item.quantity > 1 && (
                    <p className="text-muted-foreground text-xs">Quantity: {item.quantity}</p>
                  )}
                </div>

                {price && (
                  <span className="text-foreground shrink-0 text-sm font-semibold">{price}</span>
                )}

                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-accent inline-flex shrink-0 items-center gap-1 text-xs hover:underline"
                  >
                    View product
                    <ArrowUpRight className="h-3 w-3" aria-hidden />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-muted-foreground border-border border-t pt-4 text-xs">
        This is a read-only view. Only {wishlist.owner.displayName} can edit the list.
      </p>
    </div>
  );
}
