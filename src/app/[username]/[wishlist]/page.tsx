import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ArrowUpRight, Gift, Globe2, Lock } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { siteConfig } from '@/lib/site-config';
import {
  getPublicWishlist,
  type PublicWishlist,
  type PublicWishlistItem,
} from '@/lib/wishlists/public';

// Metadata and the page render in the same request, so this lookup and its
// 404 guard are shared.
const getPublicWishlistForRequest = cache(async (username: string, identifier: string) => {
  const wishlist = await getPublicWishlist(username, identifier);
  if (!wishlist) notFound();
  return wishlist;
});

interface PageProps {
  params: Promise<{ username: string; wishlist: string }>;
}

function publicPath(wishlist: PublicWishlist): string {
  return `/${encodeURIComponent(wishlist.owner.username)}/${encodeURIComponent(wishlist.slug)}`;
}

function publicItemPath(wishlist: PublicWishlist, itemId: string): string {
  return `${publicPath(wishlist)}/${encodeURIComponent(itemId)}`;
}

function formatPrice(item: PublicWishlistItem): string | null {
  if (item.currentPrice == null) return null;
  const amount = Number(item.currentPrice);
  if (!Number.isFinite(amount)) return null;
  return `${amount.toFixed(2)} ${item.currency}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username, wishlist: identifier } = await params;
  const wishlist = await getPublicWishlistForRequest(username, identifier);

  const description =
    wishlist.description ??
    `A public wishlist by ${wishlist.owner.displayName} on ${siteConfig.name}.`;

  return {
    title: `${wishlist.title} — ${wishlist.owner.displayName}`,
    description,
    alternates: {
      canonical: publicPath(wishlist),
    },
    openGraph: {
      title: wishlist.title,
      description,
      type: 'website',
    },
  };
}

export default async function PublicWishlistPage({ params }: PageProps) {
  const { username, wishlist: identifier } = await params;
  const wishlist = await getPublicWishlistForRequest(username, identifier);

  const itemCount = wishlist.items.length;
  const ownerInitial = wishlist.owner.displayName.trim().charAt(0).toUpperCase() || 'D';

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="border-border/80 bg-background/85 sticky top-0 z-10 border-b backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="text-foreground flex items-center gap-2 text-sm font-semibold tracking-tight"
          >
            <span className="bg-accent text-accent-foreground flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold">
              D
            </span>
            {siteConfig.name}
          </Link>
          <span className="border-accent/25 bg-accent/5 text-accent inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase">
            <Globe2 className="h-3 w-3" aria-hidden />
            Public wishlist
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
        <section className="border-border bg-surface overflow-hidden rounded-2xl border">
          <div className="border-accent/15 bg-accent/[0.04] border-b px-5 py-6 sm:px-8 sm:py-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-6">
              <div className="min-w-0 flex-1">
                <h1 className="text-foreground text-2xl leading-tight font-semibold break-words sm:text-3xl">
                  {wishlist.icon && <span aria-hidden>{wishlist.icon} </span>}
                  {wishlist.title}
                </h1>
                {wishlist.description && (
                  <p className="text-muted-foreground mt-2 max-w-2xl text-sm break-words">
                    {wishlist.description}
                  </p>
                )}
              </div>

              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="border-border bg-background text-foreground flex h-10 w-10 items-center justify-center rounded-full border text-sm font-semibold uppercase"
                  aria-hidden
                >
                  {ownerInitial}
                </span>
                <div className="min-w-0">
                  <p className="text-foreground truncate text-sm font-medium">
                    {wishlist.owner.displayName}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    @{wishlist.owner.username}
                  </p>
                </div>
              </div>
            </div>

            {wishlist.notice && (
              <p className="border-border bg-background/60 text-muted-foreground mt-5 rounded-lg border px-3 py-2 text-xs break-words">
                {wishlist.notice}
              </p>
            )}
          </div>

          <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 text-xs sm:px-8">
            <span>
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </span>
            <span>
              Updated{' '}
              {formatDate(wishlist.updatedAt, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3" aria-hidden />
              Read-only — only the owner can edit
            </span>
          </div>
        </section>

        {itemCount === 0 ? (
          <div className="border-border bg-surface flex flex-col items-center gap-3 rounded-2xl border px-4 py-16 text-center">
            <Gift className="text-muted-foreground/40 h-10 w-10" aria-hidden />
            <p className="text-muted-foreground text-sm">This list is empty right now.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {wishlist.items.map((item) => {
              const price = formatPrice(item);
              const itemPath = publicItemPath(wishlist, item.id);
              const subtitle = [item.brand, item.retailer, item.category]
                .filter(Boolean)
                .join(' · ');

              return (
                <li key={item.id} className="min-w-0">
                  <article className="border-border bg-surface flex h-full flex-col overflow-hidden rounded-2xl border transition-shadow hover:shadow-lg">
                    <div
                      className={`border-border/70 bg-background/60 relative flex items-center justify-center overflow-hidden border-b ${
                        item.image ? 'aspect-[4/3]' : 'h-24'
                      }`}
                    >
                      <Link
                        href={itemPath}
                        aria-label={`View ${item.title}`}
                        className="absolute inset-0 flex items-center justify-center"
                      >
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element -- public page renders arbitrary retailer images without the Next image proxy.
                          <img
                            src={item.image}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain p-4"
                          />
                        ) : (
                          <Gift className="text-muted-foreground/30 h-10 w-10" aria-hidden />
                        )}
                      </Link>
                    </div>

                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <h2 className="text-foreground line-clamp-2 text-sm font-semibold break-words">
                        <Link href={itemPath} className="hover:underline">
                          {item.title}
                        </Link>
                      </h2>
                      {subtitle && (
                        <p className="text-muted-foreground line-clamp-1 text-xs break-words">
                          {subtitle}
                        </p>
                      )}
                      {item.quantity > 1 && (
                        <p className="text-muted-foreground text-xs">Quantity: {item.quantity}</p>
                      )}

                      <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                        {price ? (
                          <span className="text-foreground text-sm font-semibold">{price}</span>
                        ) : (
                          <span className="text-muted-foreground text-xs">No price listed</span>
                        )}
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="text-accent inline-flex items-center gap-1 text-xs font-medium hover:underline"
                          >
                            View product
                            <ArrowUpRight className="h-3 w-3" aria-hidden />
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <footer className="border-border border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs sm:px-6">
          <p>Shared via {siteConfig.name}.</p>
          <Link
            href="/register"
            className="text-accent inline-flex items-center gap-1 font-medium hover:underline"
          >
            Create your own wishlist
            <ArrowUpRight className="h-3 w-3" aria-hidden />
          </Link>
        </div>
      </footer>
    </div>
  );
}
