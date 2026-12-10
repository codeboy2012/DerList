import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  BellRing,
  ExternalLink,
  Globe,
  List,
  Package,
  RefreshCw,
  ShoppingBag,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { parseStoredSellers, type StoredSeller } from '@/lib/products/sellers';
import { parseHttpUrl, toSafeImageSrc } from '@/lib/security/url';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { WishlistPriorityDisplay } from '@/components/ui/WishlistPriority';
import { refreshProductAction } from './actions';
import { saveProductAlertAction } from './alert-actions';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const user = await requireUser();

  // Only title products the caller actually tracks. An unscoped lookup here
  // would leak product titles from other accounts through the page title.
  const product = await prisma.product.findFirst({
    where: {
      id,
      wishlistItems: { some: { wishlist: { ownerId: user.id }, archived: false } },
    },
    select: { title: true },
  });
  return {
    title: product ? `${product.title} — ${siteConfig.name}` : `Product — ${siteConfig.name}`,
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const user = await requireUser();
  const { id } = await params;

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      wishlistItems: {
        where: { wishlist: { ownerId: user.id }, archived: false },
        select: {
          id: true,
          metadata: true,
          starPriority: true,
          targetPrice: true,
          currency: true,
          wishlist: { select: { id: true, title: true, icon: true } },
        },
      },
    },
  });

  // Products are shared rows; only expose one the caller has saved somewhere.
  if (!product || product.wishlistItems.length === 0) {
    notFound();
  }

  // Fetch price history
  const priceHistory = await prisma.priceHistory.findMany({
    where: { productId: id },
    orderBy: { recordedAt: 'desc' },
    take: 50,
    select: { price: true, currency: true, recordedAt: true, availability: true },
  });

  // Compute price stats
  const prices = priceHistory.map((p) => Number(p.price));
  const lowestPrice = prices.length > 0 ? Math.min(...prices) : null;
  const highestPrice = prices.length > 0 ? Math.max(...prices) : null;
  const averagePrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
  const currentPrice = product.currentPrice ? Number(product.currentPrice) : null;

  // Fetch recent changes
  const recentChanges = await prisma.productChange.findMany({
    where: { productId: id },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: { id: true, changeType: true, oldValue: true, newValue: true, createdAt: true },
  });

  // Fetch latest job status
  const latestJob = await prisma.productFetchJob.findFirst({
    where: { productId: id },
    orderBy: { createdAt: 'desc' },
    select: { status: true, finishedAt: true, error: true, attempts: true },
  });

  // Parse gallery
  let gallery: string[] = [];
  try {
    if (product.gallery) gallery = JSON.parse(product.gallery);
  } catch {
    /* ignore */
  }

  // Parse specifications
  let specs: Record<string, string> = {};
  try {
    if (product.specifications) specs = JSON.parse(product.specifications);
  } catch {
    /* ignore */
  }

  // Sellers live in each saved item's metadata. Merge every tracked item so
  // the Product View shows all stores the user has collected for this product.
  const sellerMap = new Map<string, StoredSeller>();
  for (const wishlistItem of product.wishlistItems) {
    for (const seller of parseStoredSellers(wishlistItem.metadata)) {
      const key = `${seller.name.toLowerCase()}|${seller.url.toLowerCase()}|${seller.price}`;
      if (!sellerMap.has(key)) sellerMap.set(key, seller);
    }
  }
  const sellers = [...sellerMap.values()].sort((a, b) => {
    if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
    const aPrice = Number.parseFloat(a.price);
    const bPrice = Number.parseFloat(b.price);
    if (Number.isFinite(aPrice) && Number.isFinite(bPrice)) return aPrice - bPrice;
    if (Number.isFinite(aPrice)) return -1;
    if (Number.isFinite(bPrice)) return 1;
    return a.name.localeCompare(b.name);
  });

  const canRefresh = !!product.canonicalUrl;

  // One alert per user and product. The alert target overrides the lowest
  // target price saved on the user's copies.
  const alert = await prisma.productAlert.findUnique({
    where: { userId_productId: { userId: user.id, productId: id } },
    select: {
      id: true,
      targetPrice: true,
      trackPrice: true,
      trackStock: true,
      active: true,
      lastNotifiedAt: true,
    },
  });

  const lowestItemTarget = product.wishlistItems.reduce<number | null>((lowest, item) => {
    if (
      item.targetPrice == null ||
      item.currency.toUpperCase() !== product.currency.toUpperCase()
    ) {
      return lowest;
    }
    const value = Number(item.targetPrice);
    return lowest == null || value < lowest ? value : lowest;
  }, null);
  // Only an explicit alert target fills the field. An empty field means "use
  // the lowest target on my copies", and saving it must keep that meaning.
  const alertTarget = alert?.targetPrice != null ? Number(alert.targetPrice) : null;

  // Calculate product health score
  const { calculateProductHealth } = await import('@/lib/products/health');
  const health = calculateProductHealth({
    image: product.image,
    title: product.title,
    currentPrice: product.currentPrice,
    brand: product.brand,
    retailer: product.retailer,
    sku: product.sku,
    gtin: product.gtin,
    mpn: product.mpn,
    inStock: product.inStock,
    lastFetchedAt: product.lastFetchedAt,
  });

  return (
    <div className="flex flex-col gap-8">
      {/* Back button */}
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <Link href="/wishlists" aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <Badge variant="secondary" className="text-[10px]">
          {product.source === 'IMPORTED' ? 'Imported' : 'Manual'}
        </Badge>
        <Badge
          variant={
            health.label === 'Excellent'
              ? 'success'
              : health.label === 'Good'
                ? 'default'
                : health.label === 'Fair'
                  ? 'warning'
                  : 'danger'
          }
          className="text-[10px]"
        >
          {health.score}% Health
        </Badge>
        {canRefresh && (
          <form action={refreshProductAction} className="ml-auto">
            <input type="hidden" name="productId" value={id} />
            <Button type="submit" size="sm" variant="secondary" className="gap-2">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              Refresh
            </Button>
          </form>
        )}
      </div>

      {/* Product header */}
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        {/* Image */}
        <div className="flex shrink-0 flex-col gap-3">
          {product.image ? (
            <div className="border-border bg-surface flex h-64 w-full items-center justify-center overflow-hidden rounded-md border lg:h-72 lg:w-72">
              <img
                src={product.image}
                alt={product.title}
                className="h-full w-full object-contain p-4"
              />
            </div>
          ) : (
            <div className="border-border bg-surface flex h-64 w-full items-center justify-center rounded-md border lg:h-72 lg:w-72">
              <Package className="text-muted-foreground/30 h-16 w-16" />
            </div>
          )}
          {gallery.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {gallery.slice(0, 5).map((img, i) => (
                <span
                  key={i}
                  className="border-border bg-surface flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border"
                >
                  <img src={img} alt="" className="h-full w-full object-cover" />
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex flex-1 flex-col gap-4">
          <h1 className="text-foreground max-w-4xl text-2xl font-semibold">{product.title}</h1>

          {/* Price + availability */}
          <div className="flex flex-wrap items-center gap-3">
            {currentPrice != null && (
              <span className="text-foreground text-2xl font-bold">
                {product.currency} {currentPrice.toFixed(2)}
              </span>
            )}
            {product.inStock != null && (
              <Badge variant={product.inStock ? 'success' : 'danger'}>
                {product.inStock ? 'In Stock' : 'Out of Stock'}
              </Badge>
            )}
          </div>

          {/* Price stats */}
          {lowestPrice != null && highestPrice != null && (
            <div className="flex flex-wrap gap-4">
              <div className="border-border bg-surface flex items-center gap-2 rounded-lg border px-3 py-2">
                <TrendingDown className="text-success h-4 w-4" aria-hidden />
                <div className="flex flex-col">
                  <span className="text-muted-foreground text-[10px]">Lowest</span>
                  <span className="text-success text-sm font-semibold">
                    {product.currency} {lowestPrice.toFixed(2)}
                  </span>
                </div>
              </div>
              <div className="border-border bg-surface flex items-center gap-2 rounded-lg border px-3 py-2">
                <TrendingUp className="text-danger h-4 w-4" aria-hidden />
                <div className="flex flex-col">
                  <span className="text-muted-foreground text-[10px]">Highest</span>
                  <span className="text-danger text-sm font-semibold">
                    {product.currency} {highestPrice.toFixed(2)}
                  </span>
                </div>
              </div>
              {averagePrice != null && (
                <div className="border-border bg-surface flex items-center gap-2 rounded-lg border px-3 py-2">
                  <BarChart3 className="text-accent h-4 w-4" aria-hidden />
                  <div className="flex flex-col">
                    <span className="text-muted-foreground text-[10px]">Average</span>
                    <span className="text-foreground text-sm font-semibold">
                      {product.currency} {averagePrice.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
              {currentPrice != null && lowestPrice < currentPrice && (
                <div className="border-border bg-surface flex items-center gap-2 rounded-lg border px-3 py-2">
                  <ArrowDown className="text-muted-foreground h-4 w-4" aria-hidden />
                  <div className="flex flex-col">
                    <span className="text-muted-foreground text-[10px]">Savings possible</span>
                    <span className="text-foreground text-sm font-medium">
                      {product.currency} {(currentPrice - lowestPrice).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Meta details */}
          <div className="text-muted-foreground flex flex-wrap gap-4 text-sm">
            {product.brand && (
              <span className="flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" aria-hidden />
                {product.brand}
              </span>
            )}
            {product.retailer && (
              <span className="flex items-center gap-1.5">
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden />
                {product.retailer}
              </span>
            )}
            {product.domain && (
              <span className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" aria-hidden />
                {product.domain}
              </span>
            )}
          </div>

          {product.canonicalUrl && (
            <a
              href={product.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent inline-flex items-center gap-2 text-sm hover:underline"
            >
              <ExternalLink className="h-4 w-4" aria-hidden />
              View on {product.retailer ?? product.domain ?? 'retailer'}
            </a>
          )}

          {(product.sku || product.mpn || product.gtin) && (
            <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {product.sku && <span>SKU: {product.sku}</span>}
              {product.mpn && <span>MPN: {product.mpn}</span>}
              {product.gtin && <span>GTIN: {product.gtin}</span>}
            </div>
          )}

          {product.description && (
            <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
              {product.description.length > 500
                ? `${product.description.slice(0, 500)}...`
                : product.description}
            </p>
          )}

          {/* Fetch status */}
          <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
            {product.lastFetchedAt && (
              <span>Last updated: {formatDate(product.lastFetchedAt)}</span>
            )}
            {latestJob && (
              <Badge
                variant={
                  latestJob.status === 'SUCCESS'
                    ? 'success'
                    : latestJob.status === 'FAILED'
                      ? 'danger'
                      : 'warning'
                }
                className="text-[9px]"
              >
                {latestJob.status}
              </Badge>
            )}
          </div>
        </div>
      </div>

      {/* Details grid */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* All sellers from every saved wishlist item */}
          {sellers.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                  <Store className="text-accent h-4 w-4" aria-hidden />
                  All sellers
                  <Badge variant="secondary" className="ml-auto text-[10px]">
                    {sellers.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-border divide-y">
                  {sellers.map((seller) => {
                    const href = parseHttpUrl(seller.url)?.toString() ?? null;
                    const logo = toSafeImageSrc(seller.logo);
                    const price = Number.parseFloat(seller.price);

                    return (
                      <div
                        key={`${seller.id}-${seller.name}-${seller.price}-${seller.url}`}
                        className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="bg-surface border-border flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border">
                          {logo ? (
                            <img src={logo} alt="" className="h-full w-full object-contain" />
                          ) : (
                            <Store className="text-muted-foreground h-4 w-4" aria-hidden />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-foreground text-sm font-medium">
                              {seller.name}
                            </span>
                            {seller.isPreferred && (
                              <Badge variant="accent" className="text-[9px]">
                                Preferred
                              </Badge>
                            )}
                            {seller.availability && (
                              <span className="text-muted-foreground text-[11px]">
                                {seller.availability}
                              </span>
                            )}
                          </div>
                          {seller.shipping && (
                            <p className="text-muted-foreground text-xs">
                              Shipping: {seller.shipping}
                            </p>
                          )}
                        </div>
                        <div className="ml-auto flex items-center gap-3">
                          {Number.isFinite(price) ? (
                            <span className="text-foreground text-sm font-semibold">
                              {product.currency} {price.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-xs">No price</span>
                          )}
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${seller.name}`}
                              className="text-accent hover:bg-accent/10 rounded-lg p-2 transition-colors"
                            >
                              <ExternalLink className="h-4 w-4" aria-hidden />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Price History */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <BarChart3 className="text-accent h-4 w-4" aria-hidden />
                Price History
              </CardTitle>
            </CardHeader>
            <CardContent>
              {priceHistory.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <BarChart3 className="text-muted-foreground/20 h-10 w-10" />
                  <p className="text-muted-foreground text-sm">
                    No price history recorded yet. Prices are tracked each time the product is
                    refreshed.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-border border-b text-left">
                        <th className="text-muted-foreground px-3 py-2 font-medium">Date</th>
                        <th className="text-muted-foreground px-3 py-2 font-medium">Price</th>
                        <th className="text-muted-foreground hidden px-3 py-2 font-medium sm:table-cell">
                          Change
                        </th>
                        <th className="text-muted-foreground hidden px-3 py-2 font-medium md:table-cell">
                          Availability
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-border divide-y">
                      {priceHistory.map((record, i) => {
                        const price = Number(record.price);
                        const prevPrice =
                          i < priceHistory.length - 1 ? Number(priceHistory[i + 1].price) : null;
                        const diff = prevPrice != null ? price - prevPrice : null;

                        return (
                          <tr key={i} className="hover:bg-surface/50">
                            <td className="text-muted-foreground px-3 py-2 text-xs">
                              {formatDate(record.recordedAt)}
                            </td>
                            <td className="text-foreground px-3 py-2 font-medium">
                              {record.currency} {price.toFixed(2)}
                            </td>
                            <td className="hidden px-3 py-2 sm:table-cell">
                              {diff != null && diff !== 0 ? (
                                <span
                                  className={`flex items-center gap-1 text-xs ${diff < 0 ? 'text-success' : 'text-danger'}`}
                                >
                                  {diff < 0 ? (
                                    <ArrowDown className="h-3 w-3" />
                                  ) : (
                                    <ArrowUp className="h-3 w-3" />
                                  )}
                                  {Math.abs(diff).toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </td>
                            <td className="text-muted-foreground hidden px-3 py-2 text-xs md:table-cell">
                              {record.availability ?? '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Changes */}
          {recentChanges.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Recent Changes</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {recentChanges.map((change) => (
                    <div
                      key={change.id}
                      className="bg-surface flex items-center justify-between gap-3 rounded-lg px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[9px]">
                          {change.changeType}
                        </Badge>
                        <span className="text-muted-foreground text-xs line-through">
                          {change.oldValue ?? '—'}
                        </span>
                        <span className="text-foreground text-xs">{change.newValue ?? '—'}</span>
                      </div>
                      <span className="text-muted-foreground text-[11px]">
                        {formatDate(change.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {/* Price and stock alert */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <BellRing className="text-accent h-4 w-4" aria-hidden />
                Price &amp; stock alert
                {alert && (
                  <Badge
                    variant={alert.active ? 'success' : 'warning'}
                    className="ml-auto text-[9px]"
                  >
                    {alert.active ? 'Active' : 'Paused'}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form action={saveProductAlertAction} className="flex flex-col gap-3">
                <input type="hidden" name="productId" value={id} />

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="alert-target" className="text-muted-foreground text-xs">
                    Notify me at or below
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="alert-target"
                      name="targetPrice"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      defaultValue={alertTarget ?? ''}
                      placeholder={lowestItemTarget != null ? 'Lowest target' : 'Target price'}
                      className="h-9"
                    />
                    <span className="text-muted-foreground text-xs font-medium">
                      {product.currency}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    {alertTarget == null
                      ? 'Leave this empty to use the lowest target price on your copies.'
                      : 'Checks run when the product refreshes.'}
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-foreground flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      name="trackPrice"
                      defaultChecked={alert?.trackPrice ?? true}
                      className="accent-accent h-3.5 w-3.5"
                    />
                    Price drops
                  </label>
                  <label className="text-foreground flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      name="trackStock"
                      defaultChecked={alert?.trackStock ?? true}
                      className="accent-accent h-3.5 w-3.5"
                    />
                    Back in stock
                  </label>
                  <label className="text-foreground flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={alert?.active ?? true}
                      className="accent-accent h-3.5 w-3.5"
                    />
                    Alert is active
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" name="intent" value="save" size="sm">
                    Save alert
                  </Button>
                  {alert && (
                    <Button type="submit" name="intent" value="remove" size="sm" variant="ghost">
                      Remove
                    </Button>
                  )}
                </div>

                {alert?.lastNotifiedAt && (
                  <p className="text-muted-foreground text-[11px]">
                    Last notified {formatDate(alert.lastNotifiedAt)}
                  </p>
                )}
              </form>
            </CardContent>
          </Card>

          {/* On your wishlists */}
          {product.wishlistItems.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                  <List className="text-accent h-4 w-4" aria-hidden />
                  On your wishlists
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-2">
                  {product.wishlistItems.map((wi) => (
                    <Link
                      key={wi.id}
                      href={`/wishlists/${wi.wishlist.id}`}
                      className="hover:bg-surface flex items-center gap-3 rounded-lg px-3 py-2 transition-colors"
                    >
                      <span className="text-base">{wi.wishlist.icon || '📋'}</span>
                      <span className="text-foreground text-sm font-medium">
                        {wi.wishlist.title}
                      </span>
                      {wi.starPriority > 1 && <WishlistPriorityDisplay value={wi.starPriority} />}
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Specifications */}
          {Object.keys(specs).length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Specifications</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(specs).map(([key, value]) => (
                    <div key={key} className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground text-xs font-medium">{key}</dt>
                      <dd className="text-foreground text-sm">{value}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
