import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ArrowLeft, ArrowUpRight, ExternalLink, Gift, Globe2 } from 'lucide-react';
import { formatDealLabel } from '@/lib/format';
import { siteConfig } from '@/lib/site-config';
import { getPublicWishlistItem, type PublicWishlistItemDetail } from '@/lib/wishlists/public';
import { Logo } from '@/components/ui/Logo';

// Metadata and the page render in the same request, so this lookup and its
// 404 guard are shared. The lookup itself is scoped to the list in the URL.
const getItemForRequest = cache(async (username: string, wishlist: string, item: string) => {
  const result = await getPublicWishlistItem(username, wishlist, item);
  if (!result) notFound();
  return result;
});

interface PageProps {
  params: Promise<{ username: string; wishlist: string; item: string }>;
}

function publicWishlistBasePath(item: PublicWishlistItemDetail): string {
  return `/${encodeURIComponent(item.wishlist.owner.username)}/${encodeURIComponent(
    item.wishlist.slug
  )}`;
}

function publicWishlistPath(item: PublicWishlistItemDetail): string {
  return `${publicWishlistBasePath(item)}?view=category`;
}

function publicItemPath(item: PublicWishlistItemDetail): string {
  return `${publicWishlistBasePath(item)}/${encodeURIComponent(item.id)}`;
}

function formatMoney(
  amount: PublicWishlistItemDetail['currentPrice'],
  currency: string
): string | null {
  if (amount == null) return null;
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  return `${value.toFixed(2)} ${currency}`;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
        {label}
      </dt>
      <dd className="text-foreground mt-0.5 text-sm break-words">{value}</dd>
    </div>
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username, wishlist: identifier, item: itemId } = await params;
  const item = await getItemForRequest(username, identifier, itemId);

  const description =
    item.description ??
    `An item on ${item.wishlist.title}, a public wishlist by ${item.wishlist.owner.displayName} on ${siteConfig.name}.`;

  return {
    title: `${item.title} — ${item.wishlist.title}`,
    description,
    alternates: {
      canonical: publicItemPath(item),
    },
    openGraph: {
      title: item.title,
      description,
      type: 'website',
      ...(item.image ? { images: [item.image] } : {}),
    },
  };
}

export default async function PublicWishlistItemPage({ params }: PageProps) {
  const { username, wishlist: identifier, item: itemId } = await params;
  const item = await getItemForRequest(username, identifier, itemId);

  const wishlistPath = publicWishlistPath(item);
  const price = formatMoney(item.currentPrice, item.currency);
  const originalPrice = formatMoney(item.originalPrice, item.currency);
  const dealLabel = formatDealLabel({
    currentPrice: item.currentPrice == null ? null : Number(item.currentPrice),
    originalPrice: item.originalPrice == null ? null : Number(item.originalPrice),
    dealInfo: item.dealInfo,
    currency: item.currency,
  });
  const subtitle = [item.brand, item.model].filter(Boolean).join(' · ');
  const ownerInitial = item.wishlist.owner.displayName.trim().charAt(0).toUpperCase() || 'D';

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="border-border/80 bg-background/85 sticky top-0 z-10 border-b backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" aria-label={`${siteConfig.name} home`}>
            <Logo size="sm" />
          </Link>
          <Link
            href={wishlistPath}
            className="text-muted-foreground hover:text-foreground inline-flex min-w-0 items-center gap-1.5 text-xs font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">Back to wishlist</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
        <nav
          aria-label="Breadcrumb"
          className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs"
        >
          <Link
            href={wishlistPath}
            className="hover:text-foreground inline-flex min-w-0 items-center gap-1.5 truncate font-medium"
          >
            {item.wishlist.icon && <span aria-hidden>{item.wishlist.icon}</span>}
            <span className="truncate">{item.wishlist.title}</span>
          </Link>
          <span aria-hidden>/</span>
          <span className="text-foreground truncate">{item.title}</span>
        </nav>

        <article className="border-border bg-surface overflow-hidden rounded-lg border">
          <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="border-border/70 bg-background/60 relative flex min-h-[16rem] items-center justify-center border-b p-6 md:border-r md:border-b-0">
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- public page renders arbitrary retailer images without the Next image proxy.
                <img
                  src={item.image}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-contain p-6"
                />
              ) : (
                <Gift className="text-muted-foreground/30 h-16 w-16" aria-hidden />
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="border-accent/25 bg-accent/5 text-accent inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.12em] uppercase">
                  <Globe2 className="h-3 w-3" aria-hidden />
                  Public item
                </span>
                {item.availability && (
                  <span className="border-border bg-background text-muted-foreground rounded-full border px-2.5 py-1 text-[10px] font-medium break-words">
                    {item.availability}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <h1 className="text-foreground text-2xl leading-tight font-semibold break-words sm:text-3xl">
                  {item.title}
                </h1>
                {subtitle && (
                  <p className="text-muted-foreground mt-2 text-sm break-words">{subtitle}</p>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                {price ? (
                  <span className="text-foreground text-2xl font-bold">{price}</span>
                ) : (
                  <span className="text-muted-foreground text-sm">No price listed</span>
                )}
                {originalPrice && originalPrice !== price && (
                  <span className="text-muted-foreground text-sm line-through">
                    {originalPrice}
                  </span>
                )}
              </div>

              {dealLabel && (
                <p className="border-border bg-background/60 text-muted-foreground rounded-lg border px-3 py-2 text-xs break-words">
                  {dealLabel}
                </p>
              )}

              {item.description && (
                <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed break-words whitespace-pre-line">
                  {item.description}
                </p>
              )}

              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                {item.brand && <Fact label="Brand" value={item.brand} />}
                {item.model && <Fact label="Model" value={item.model} />}
                {item.condition && <Fact label="Condition" value={item.condition} />}
                {item.retailer && <Fact label="Retailer" value={item.retailer} />}
                {item.category && <Fact label="Category" value={item.category} />}
                {item.quantity > 1 && <Fact label="Quantity" value={String(item.quantity)} />}
              </dl>

              <div className="mt-auto flex flex-wrap items-center gap-4 pt-2">
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="bg-accent text-accent-foreground inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold hover:opacity-90"
                  >
                    {item.retailer ? `View at ${item.retailer}` : 'View product'}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                )}
                <Link
                  href={wishlistPath}
                  className="text-accent inline-flex items-center gap-1 text-xs font-medium hover:underline"
                >
                  See full wishlist
                  <ArrowUpRight className="h-3 w-3" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </article>

        <section className="border-border bg-surface flex flex-col gap-4 rounded-lg border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs">Part of a public wishlist</p>
            <Link
              href={wishlistPath}
              className="text-foreground mt-1 inline-flex min-w-0 items-center gap-2 text-sm font-semibold hover:underline"
            >
              <span aria-hidden>{item.wishlist.icon || '📋'}</span>
              <span className="truncate">{item.wishlist.title}</span>
            </Link>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="border-border bg-background text-foreground flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold uppercase"
              aria-hidden
            >
              {ownerInitial}
            </span>
            <div className="min-w-0">
              <p className="text-foreground truncate text-sm font-medium">
                {item.wishlist.owner.displayName}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                @{item.wishlist.owner.username}
              </p>
            </div>
          </div>
        </section>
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
