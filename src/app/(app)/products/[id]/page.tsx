import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  BellRing,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Info,
  List,
  Lock,
  Package,
  ReceiptText,
  RefreshCw,
  Star,
  Store,
  Tag,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { requireUser } from '@/lib/auth';
import { formatDate, formatPrice } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { parseStoredSellers, type StoredSeller } from '@/lib/products/sellers';
import { readSpecEntries } from '@/lib/products/specs';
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

type MetadataRecord = Record<string, unknown>;

interface SpecRow {
  key: string;
  value: string;
  unit: string;
}

interface PricePointRow {
  date: string;
  price: number;
  seller: string | null;
  availability: string | null;
}

const PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

const MONEY_TEXT = /^\s*[$€£¥]?\s*\d[\d,]*(?:\.\d+)?\s*$/;

function readMetadata(raw: string | null): MetadataRecord {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as MetadataRecord)
      : {};
  } catch {
    return {};
  }
}

function hasValue(value: unknown): boolean {
  if (value == null || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function mergeMetadata(items: Array<{ metadata: string | null }>): MetadataRecord {
  const merged: MetadataRecord = {};
  for (const item of items) {
    const metadata = readMetadata(item.metadata);
    for (const [key, value] of Object.entries(metadata)) {
      if (!hasValue(value)) continue;
      if (key === 'priceLocked') {
        if (value === true || value === 'true') merged[key] = true;
        continue;
      }
      if (key === 'priceHistory' && Array.isArray(value)) {
        const current = merged[key];
        if (!Array.isArray(current) || value.length > current.length) merged[key] = value;
        continue;
      }
      if (!hasValue(merged[key])) merged[key] = value;
    }
  }
  return merged;
}

function textValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function numberValue(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const amount = Number.parseFloat(value.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

function readList(value: unknown): string[] {
  const values = Array.isArray(value)
    ? value.flatMap((entry) => (typeof entry === 'string' ? entry.split(',') : []))
    : typeof value === 'string'
      ? value.split(',')
      : [];
  return [...new Set(values.map((entry) => entry.trim()).filter(Boolean))];
}

function parseSpecs(metadata: MetadataRecord): SpecRow[] {
  return readSpecEntries(metadata).flatMap((entry): SpecRow[] => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    const key = textValue(row.key ?? row.name);
    const value = textValue(row.value);
    const unit = textValue(row.unit);
    if (!key && !value) return [];
    return [{ key: key || 'Specification', value, unit }];
  });
}

function parsePriceHistory(metadata: MetadataRecord): PricePointRow[] {
  const raw = metadata.priceHistory;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): PricePointRow[] => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    const date = textValue(row.date);
    const price = typeof row.price === 'number' ? row.price : numberValue(row.price);
    if (!date || price == null || !Number.isFinite(price)) return [];
    return [{ date, price, seller: textValue(row.seller) || null, availability: null }];
  });
}

function humanize(value: string): string {
  return value
    .toLowerCase()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function priorityText(value: string): string {
  return PRIORITY_LABELS[value] ?? (humanize(value) || '—');
}

function dateValue(value: string): number {
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function dateKey(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

function safeDate(value: string | Date | null | undefined, withTime = false): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : null;
  return formatDate(date, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : undefined);
}

function displayDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'mm/dd/yyyy') return null;
  return safeDate(trimmed);
}

function availabilityIsInStock(value: string | null | undefined): boolean {
  if (!value) return false;
  return !/out of stock|sold out|unavailable|backorder/i.test(value);
}

function formatMoneyValue(value: string, currency: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '—';
  if (MONEY_TEXT.test(trimmed)) {
    const amount = Number.parseFloat(trimmed.replace(/[^0-9.-]/g, ''));
    if (Number.isFinite(amount)) return formatPrice(amount, { currency });
  }
  return trimmed;
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid gap-0.5 px-3 py-2.5 sm:grid-cols-[160px_minmax(0,1fr)] sm:gap-3">
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className="text-foreground min-w-0 text-sm break-words">{value}</dd>
    </div>
  );
}

function PriceRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span
        className={cn('text-foreground min-w-0 text-right break-words', strong && 'font-semibold')}
      >
        {value}
      </span>
    </div>
  );
}

function MiniField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
        {label}
      </dt>
      <dd className="text-foreground mt-0.5 text-xs break-words">{value}</dd>
    </div>
  );
}

function TagList({ values }: { values: string[] }) {
  if (values.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {values.map((value) => (
        <Badge key={value} variant="outline" className="tracking-normal normal-case">
          {value}
        </Badge>
      ))}
    </div>
  );
}

function ExternalLinkText({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-accent-text inline-flex max-w-full items-start gap-1 hover:underline"
    >
      <span className="break-all">{children}</span>
      <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
    </a>
  );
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
    select: {
      title: true,
      wishlistItems: {
        where: { wishlist: { ownerId: user.id }, archived: false },
        orderBy: { updatedAt: 'desc' },
        take: 1,
        select: { title: true },
      },
    },
  });
  const title = product?.wishlistItems[0]?.title || product?.title;
  return {
    title: title ? `${title} — ${siteConfig.name}` : `Product — ${siteConfig.name}`,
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
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          title: true,
          metadata: true,
          starPriority: true,
          priority: true,
          targetPrice: true,
          quantity: true,
          currency: true,
          notes: true,
          description: true,
          category: true,
          purchased: true,
          purchasedAt: true,
          condition: true,
          availability: true,
          url: true,
          image: true,
          brand: true,
          model: true,
          retailer: true,
          currentPrice: true,
          originalPrice: true,
          dealInfo: true,
          createdAt: true,
          updatedAt: true,
          wishlist: { select: { id: true, title: true, icon: true } },
        },
      },
    },
  });

  // Products are shared rows; only expose one the caller has saved somewhere.
  if (!product || product.wishlistItems.length === 0) {
    notFound();
  }

  const primaryItem = product.wishlistItems[0];
  if (!primaryItem) {
    notFound();
  }

  const [priceHistory, recentChanges, latestJob, alert] = await Promise.all([
    prisma.priceHistory.findMany({
      where: { productId: id },
      orderBy: { recordedAt: 'desc' },
      take: 200,
      select: { price: true, currency: true, recordedAt: true, availability: true },
    }),
    prisma.productChange.findMany({
      where: { productId: id },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { id: true, changeType: true, oldValue: true, newValue: true, createdAt: true },
    }),
    prisma.productFetchJob.findFirst({
      where: { productId: id },
      orderBy: { createdAt: 'desc' },
      select: { status: true, finishedAt: true, error: true, attempts: true },
    }),
    prisma.productAlert.findUnique({
      where: { userId_productId: { userId: user.id, productId: id } },
      select: {
        id: true,
        targetPrice: true,
        trackPrice: true,
        trackStock: true,
        active: true,
        lastNotifiedAt: true,
      },
    }),
  ]);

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
    const aPrice = numberValue(a.price);
    const bPrice = numberValue(b.price);
    if (aPrice != null && bPrice != null) return aPrice - bPrice;
    if (aPrice != null) return -1;
    if (bPrice != null) return 1;
    return a.name.localeCompare(b.name);
  });
  const preferredSeller = sellers.find((seller) => seller.isPreferred) ?? sellers[0] ?? null;
  const lowestSellerPrice = sellers.reduce<number | null>((lowest, seller) => {
    const price = numberValue(seller.price);
    return price == null ? lowest : lowest == null || price < lowest ? price : lowest;
  }, null);

  const metadata = mergeMetadata(product.wishlistItems);

  const currentPrice =
    primaryItem.currentPrice != null
      ? Number(primaryItem.currentPrice)
      : product.currentPrice != null
        ? Number(product.currentPrice)
        : lowestSellerPrice;

  const sellerAtCurrentPrice =
    currentPrice == null
      ? null
      : (sellers.find((seller) => {
          const price = numberValue(seller.price);
          return price != null && Math.abs(price - currentPrice) < 0.005 && seller.isPreferred;
        }) ??
        sellers.find((seller) => {
          const price = numberValue(seller.price);
          return price != null && Math.abs(price - currentPrice) < 0.005;
        }));
  const primarySeller = sellerAtCurrentPrice ?? preferredSeller;

  const title = primaryItem.title || product.title;
  const brand = primaryItem.brand || product.brand || '';
  const description = primaryItem.description || product.description || '';
  const condition = primaryItem.condition || '';
  const category = primaryItem.category || textValue(metadata.wishlistCategory);
  const subCategory = textValue(metadata.subCategory);
  const model = textValue(metadata.model) || primaryItem.model || '';
  const sku = textValue(metadata.sku) || product.sku;
  const upc = textValue(metadata.upc) || product.upc;
  const asin = textValue(metadata.asin) || product.asin;
  const mpn = textValue(metadata.mpn) || product.mpn;
  const gtin = product.gtin || '';
  const tags = readList(metadata.tags);
  const priceRange = textValue(metadata.priceRange);
  const rating = numberValue(metadata.rating);
  const reviewCount = numberValue(metadata.reviewCount);
  const extractionConfidence = textValue(metadata.extractionConfidence);
  const importedFrom = textValue(metadata.importedFrom);
  const lastSynced = textValue(metadata.lastSynced);
  const provider = textValue(metadata.provider);
  const providerLabel = provider || importedFrom;

  const rawCurrency =
    primaryItem.currency || product.currency || textValue(metadata.currency) || 'USD';
  const currency = /^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : 'USD';

  const originalPrice = product.wishlistItems.reduce<number | null>((value, item) => {
    if (value != null || item.originalPrice == null) return value;
    return Number(item.originalPrice);
  }, null);

  const retailer = primaryItem.retailer || product.retailer || preferredSeller?.name || '';
  const sellerName = primarySeller?.name || retailer || '';
  const sellerLogo = toSafeImageSrc(primarySeller?.logo);
  const sellerPrice = primarySeller ? numberValue(primarySeller.price) : null;
  const productUrl =
    parseHttpUrl(primaryItem.url)?.toString() ??
    parseHttpUrl(product.canonicalUrl)?.toString() ??
    null;
  const storeUrl = parseHttpUrl(textValue(metadata.storeUrl))?.toString() ?? null;
  const buyUrl = parseHttpUrl(primarySeller?.url)?.toString() ?? productUrl;
  const linkSellerName = primarySeller?.url ? sellerName : retailer || sellerName;

  const availabilityText =
    primarySeller?.availability || product.availability || primaryItem.availability || '';
  const availabilityInStock = availabilityText ? availabilityIsInStock(availabilityText) : null;
  const inStock = availabilityInStock ?? product.inStock ?? null;
  const hasOtherInStockSeller = sellers.some(
    (seller) => seller !== primarySeller && availabilityIsInStock(seller.availability)
  );
  const preferOtherOffers = inStock === false && hasOtherInStockSeller;

  // Images: the native primary first, then the product gallery and every image
  // saved on the user's copies. Duplicates and unsafe URLs are dropped.
  const galleryImages: string[] = [];
  try {
    if (product.gallery) {
      const parsed: unknown = JSON.parse(product.gallery);
      if (Array.isArray(parsed)) {
        for (const value of parsed) {
          if (typeof value === 'string') galleryImages.push(value);
        }
      }
    }
  } catch {
    /* ignore malformed gallery JSON */
  }

  const itemImages = product.wishlistItems.flatMap((item) => {
    const itemMetadata = readMetadata(item.metadata);
    return Array.isArray(itemMetadata.images)
      ? itemMetadata.images.filter(
          (value): value is string => typeof value === 'string' && value.trim().length > 0
        )
      : [];
  });

  const images = [
    ...new Set(
      [
        primaryItem.image,
        ...itemImages,
        product.image,
        ...galleryImages,
        ...product.wishlistItems.map((item) => item.image),
      ].flatMap((raw) => {
        const safe = toSafeImageSrc(raw);
        return safe ? [safe] : [];
      })
    ),
  ];
  const primaryImage = images[0] ?? null;

  // Specifications: canonical metadata rows first, then the legacy product JSON.
  const metadataSpecs = parseSpecs(metadata);
  let legacySpecs: Record<string, string> = {};
  try {
    if (product.specifications) {
      const parsed: unknown = JSON.parse(product.specifications);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        legacySpecs = Object.fromEntries(
          Object.entries(parsed as Record<string, unknown>)
            .map(([key, value]) => [key, textValue(value)] as const)
            .filter(([, value]) => Boolean(value))
        );
      }
    }
  } catch {
    /* ignore malformed specifications JSON */
  }
  const specs: SpecRow[] =
    metadataSpecs.length > 0
      ? metadataSpecs
      : Object.entries(legacySpecs).map(([key, value]) => ({ key, value, unit: '' }));

  const salePrice = textValue(metadata.salePrice);
  const dealText =
    primaryItem.dealInfo && numberValue(primaryItem.dealInfo) == null
      ? primaryItem.dealInfo.trim()
      : '';
  const discountPercent =
    numberValue(metadata.discountPercent) ??
    (currentPrice != null && originalPrice != null && originalPrice > currentPrice
      ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
      : null);
  const dealAmount =
    numberValue(metadata.dealAmount) ??
    (currentPrice != null && originalPrice != null && originalPrice > currentPrice
      ? originalPrice - currentPrice
      : null);
  const savings = dealAmount;
  const subtotal = currentPrice;
  const shippingRaw = textValue(metadata.shippingCost) || primarySeller?.shipping || '';
  const taxRaw = textValue(metadata.tax) || primarySeller?.tax || '';
  const shippingLabel = shippingRaw ? formatMoneyValue(shippingRaw, currency) : '—';
  const taxLabel = taxRaw ? formatMoneyValue(taxRaw, currency) : '—';
  const shippingAmount = numberValue(shippingRaw);
  const taxAmount = numberValue(taxRaw);
  const finalTotal =
    numberValue(metadata.finalTotal) ??
    (currentPrice != null ? currentPrice + (shippingAmount ?? 0) + (taxAmount ?? 0) : null);
  const coupon = textValue(metadata.coupon) || primarySeller?.coupon || '';
  const promoCode = textValue(metadata.promoCode) || primarySeller?.promoCode || '';
  const priceLocked = metadata.priceLocked === true || metadata.priceLocked === 'true';

  // Price history: SerpAPI points include the seller, which the database rows
  // do not. Imported points win; unmatched refresh rows are kept alongside.
  const metadataHistory = parsePriceHistory(metadata).sort(
    (a, b) => dateValue(b.date) - dateValue(a.date)
  );
  const databaseHistory: PricePointRow[] = priceHistory.map((record) => ({
    date: record.recordedAt.toISOString(),
    price: Number(record.price),
    seller: null,
    availability: record.availability,
  }));
  const metadataHistoryKeys = new Set(
    metadataHistory.map((row) => `${dateKey(row.date)}|${row.price.toFixed(2)}`)
  );
  const historyRows = [
    ...metadataHistory,
    ...(metadataHistory.length > 0
      ? databaseHistory.filter(
          (row) => !metadataHistoryKeys.has(`${dateKey(row.date)}|${row.price.toFixed(2)}`)
        )
      : databaseHistory),
  ].sort((a, b) => dateValue(b.date) - dateValue(a.date));
  const historySource =
    metadataHistory.length > 0 ? provider || importedFrom || 'Imported' : 'Price refreshes';
  const showHistorySeller = metadataHistory.length > 0;
  const showHistoryAvailability = historyRows.some((row) => Boolean(row.availability));
  const recordedPrices = historyRows.map((row) => row.price);
  const lowestRecordedPrice = recordedPrices.length > 0 ? Math.min(...recordedPrices) : null;
  const highestRecordedPrice = recordedPrices.length > 0 ? Math.max(...recordedPrices) : null;
  const averageRecordedPrice =
    recordedPrices.length > 0
      ? recordedPrices.reduce((sum, price) => sum + price, 0) / recordedPrices.length
      : null;
  const historyRange =
    lowestRecordedPrice != null && highestRecordedPrice != null
      ? `${formatPrice(lowestRecordedPrice, { currency })} – ${formatPrice(highestRecordedPrice, {
          currency,
        })}`
      : null;

  const itemCreatedAt = product.wishlistItems.reduce(
    (earliest, item) => (item.createdAt < earliest ? item.createdAt : earliest),
    primaryItem.createdAt
  );
  const itemUpdatedAt = product.wishlistItems.reduce(
    (latest, item) => (item.updatedAt > latest ? item.updatedAt : latest),
    primaryItem.updatedAt
  );

  const canRefresh = !!product.canonicalUrl;

  // One alert per user and product. The alert target overrides the lowest
  // target price saved on the user's copies.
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
    image: primaryImage,
    title,
    currentPrice,
    brand,
    retailer,
    sku,
    gtin,
    mpn,
    inStock,
    lastFetchedAt: product.lastFetchedAt,
  });

  const backHref = `/wishlists/${primaryItem.wishlist.id}`;
  const wishlistTitle = primaryItem.wishlist.title;
  const buyPrice = currentPrice ?? sellerPrice;
  const availabilityLabel =
    availabilityText || (inStock == null ? '—' : inStock ? 'In stock' : 'Out of stock');

  return (
    <div className="flex flex-col gap-6">
      {/* Header: breadcrumb, identity and actions */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="ghost" size="icon" className="h-8 w-8">
            <Link href={backHref} aria-label={`Back to ${wishlistTitle}`}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <nav
            aria-label="Breadcrumb"
            className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs"
          >
            <Link href="/wishlists" className="hover:text-foreground transition-colors">
              Wishlists
            </Link>
            <ChevronRight className="h-3 w-3 shrink-0" aria-hidden />
            <Link
              href={backHref}
              className="hover:text-foreground max-w-[180px] truncate transition-colors"
            >
              {wishlistTitle}
            </Link>
            <ChevronRight className="h-3 w-3 shrink-0" aria-hidden />
            <span className="text-foreground max-w-[180px] truncate">{brand || 'Product'}</span>
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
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
            >
              {health.score}% Health
            </Badge>
            {priceLocked && (
              <Badge variant="warning">
                <Lock className="h-3 w-3" aria-hidden />
                Price locked
              </Badge>
            )}
            {canRefresh && (
              <form action={refreshProductAction}>
                <input type="hidden" name="productId" value={id} />
                <Button type="submit" size="sm" variant="secondary" className="gap-2">
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  Refresh
                </Button>
              </form>
            )}
          </div>
        </div>

        <div>
          <h1 className="text-foreground max-w-5xl text-2xl leading-tight font-semibold sm:text-3xl">
            {title}
          </h1>
          <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {brand && (
              <span className="inline-flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" aria-hidden />
                {brand}
              </span>
            )}
            {condition && (
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                {condition}
              </span>
            )}
            <span>
              {sellers.length} {sellers.length === 1 ? 'seller' : 'sellers'}
            </span>
            <span>
              {images.length} {images.length === 1 ? 'image' : 'images'}
            </span>
            {rating != null && rating > 0 && (
              <span className="inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" aria-hidden />
                {rating.toFixed(1)}
                {reviewCount != null && reviewCount > 0 ? ` (${reviewCount} reviews)` : ''}
              </span>
            )}
            {providerLabel && <span>via {providerLabel}</span>}
          </div>
        </div>
      </div>

      <h2 className="sr-only">Product details</h2>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Gallery */}
        <div className="min-w-0 xl:col-start-1 xl:row-start-1">
          <Card className="overflow-hidden">
            <div className="bg-surface relative flex h-72 items-center justify-center p-6 sm:h-96 xl:h-[420px]">
              {primaryImage ? (
                <img
                  src={primaryImage}
                  alt={title}
                  className="h-full w-full object-contain"
                  fetchPriority="high"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-center">
                  <Package className="text-muted-foreground/30 h-12 w-12" aria-hidden />
                  <span className="text-muted-foreground text-xs">No product image</span>
                </div>
              )}
              {primaryImage && (
                <Badge variant="secondary" className="absolute top-3 left-3">
                  Primary
                </Badge>
              )}
              {images.length > 1 && (
                <Badge variant="secondary" className="absolute top-3 right-3">
                  {images.length} images
                </Badge>
              )}
            </div>
            {images.length > 1 && (
              <div className="border-border flex gap-2 overflow-x-auto border-t p-3">
                {images.map((image, index) => (
                  <a
                    key={`${image}-${index}`}
                    href={image}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open image ${index + 1} of ${images.length}`}
                    className={cn(
                      'border-border bg-surface hover:border-border-hover flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border transition-colors',
                      index === 0 && 'border-accent'
                    )}
                  >
                    <img src={image} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </a>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Buy box */}
        <div className="min-w-0 xl:col-start-2 xl:row-start-1">
          <Card className="border-t-accent border-t-2">
            <CardContent className="flex flex-col gap-4 p-5">
              <div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-foreground text-3xl font-bold tracking-tight">
                    {buyPrice != null ? formatPrice(buyPrice, { currency }) : 'No price'}
                  </span>
                  <span className="text-muted-foreground text-xs font-medium">{currency}</span>
                  {discountPercent != null && discountPercent > 0 && (
                    <Badge variant="success">{discountPercent}% off</Badge>
                  )}
                </div>
                {originalPrice != null && (
                  <p className="text-muted-foreground mt-1 text-sm line-through">
                    {formatPrice(originalPrice, { currency })}
                  </p>
                )}
                {savings != null && savings > 0 && (
                  <p className="text-success mt-1 text-sm font-medium">
                    You save {formatPrice(savings, { currency })}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {inStock != null ? (
                  <Badge variant={inStock ? 'success' : 'danger'}>{availabilityLabel}</Badge>
                ) : availabilityText ? (
                  <Badge variant="secondary">{availabilityText}</Badge>
                ) : null}
              </div>

              <div className="border-border divide-border divide-y border-y text-sm">
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">Sold by</span>
                  <span className="text-foreground flex min-w-0 items-center gap-1.5 font-medium">
                    {sellerLogo && (
                      <img
                        src={sellerLogo}
                        alt=""
                        className="h-4 w-4 rounded-sm object-contain"
                        loading="lazy"
                      />
                    )}
                    <span className="truncate">{sellerName || '—'}</span>
                    {primarySeller?.isVerified && (
                      <BadgeCheck
                        className="text-success h-3.5 w-3.5 shrink-0"
                        aria-label="Verified seller"
                      />
                    )}
                  </span>
                </div>
                {sellerPrice != null &&
                  currentPrice != null &&
                  Math.abs(sellerPrice - currentPrice) >= 0.005 && (
                    <div className="flex items-center justify-between gap-3 py-2">
                      <span className="text-muted-foreground">Seller price</span>
                      <span className="text-foreground font-medium">
                        {formatPrice(sellerPrice, { currency })}
                      </span>
                    </div>
                  )}
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="text-foreground font-medium">{shippingLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">Tax</span>
                  <span className="text-foreground font-medium">{taxLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">Quantity wanted</span>
                  <span className="text-foreground font-medium">{primaryItem.quantity}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {preferOtherOffers ? (
                  <Button asChild size="lg" className="w-full gap-2">
                    <a href="#sellers">
                      <Store className="h-4 w-4" aria-hidden />
                      See other offers
                    </a>
                  </Button>
                ) : buyUrl ? (
                  <Button asChild size="lg" className="w-full gap-2">
                    <a href={buyUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" aria-hidden />
                      View at {linkSellerName || 'retailer'}
                    </a>
                  </Button>
                ) : (
                  <Button size="lg" className="w-full" disabled>
                    No store link
                  </Button>
                )}
                {storeUrl && storeUrl !== buyUrl && (
                  <Button asChild variant="secondary" size="sm" className="w-full gap-2">
                    <a href={storeUrl} target="_blank" rel="noopener noreferrer">
                      <Globe className="h-3.5 w-3.5" aria-hidden />
                      Visit store page
                    </a>
                  </Button>
                )}
              </div>

              {(lowestRecordedPrice != null || product.lastFetchedAt) && (
                <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  {lowestRecordedPrice != null && (
                    <span>Lowest recorded {formatPrice(lowestRecordedPrice, { currency })}</span>
                  )}
                  {product.lastFetchedAt && (
                    <span>Updated {formatDate(product.lastFetchedAt)}</span>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Details */}
        <div className="flex min-w-0 flex-col gap-6 xl:col-start-1 xl:row-start-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Info className="text-accent h-4 w-4" aria-hidden />
                Item specifics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-border border-border divide-y overflow-hidden rounded-lg border">
                <DetailRow label="Brand" value={brand || '—'} />
                <DetailRow label="Model" value={model || '—'} />
                <DetailRow label="MPN" value={mpn || '—'} />
                <DetailRow label="SKU" value={sku || '—'} />
                <DetailRow label="UPC" value={upc || '—'} />
                <DetailRow label="ASIN" value={asin || '—'} />
                {gtin && gtin !== upc && <DetailRow label="GTIN" value={gtin} />}
                <DetailRow label="Condition" value={condition || '—'} />
                <DetailRow label="Category" value={category || '—'} />
                <DetailRow label="Sub category" value={subCategory || '—'} />
                <DetailRow label="Retailer" value={retailer || '—'} />
                {product.domain && <DetailRow label="Domain" value={product.domain} />}
                {product.retailerProductId && (
                  <DetailRow label="Retailer product ID" value={product.retailerProductId} />
                )}
                <DetailRow label="Availability" value={availabilityLabel} />
                {priceRange && <DetailRow label="Price range" value={priceRange} />}
                <DetailRow label="Tags" value={<TagList values={tags} />} />
                <DetailRow
                  label="Store URL"
                  value={
                    storeUrl ? <ExternalLinkText href={storeUrl}>{storeUrl}</ExternalLinkText> : '—'
                  }
                />
                <DetailRow
                  label="Product URL"
                  value={
                    productUrl ? (
                      <ExternalLinkText href={productUrl}>{productUrl}</ExternalLinkText>
                    ) : (
                      '—'
                    )
                  }
                />
              </dl>
            </CardContent>
          </Card>

          {specs.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <List className="text-accent h-4 w-4" aria-hidden />
                  Specifications
                  <Badge variant="secondary" className="ml-auto text-[10px]">
                    {specs.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="border-border overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-surface">
                      <tr>
                        <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                          Name
                        </th>
                        <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                          Value
                        </th>
                        <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                          Unit
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-border divide-y">
                      {specs.map((spec, index) => (
                        <tr key={`${spec.key}-${index}`}>
                          <td className="text-muted-foreground px-3 py-2 text-xs">{spec.key}</td>
                          <td className="text-foreground px-3 py-2">{spec.value || '—'}</td>
                          <td className="text-muted-foreground px-3 py-2 text-xs">
                            {spec.unit || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {description && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>About this product</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-line">
                  {description}
                </p>
              </CardContent>
            </Card>
          )}

          <Card id="sellers" className="scroll-mt-24">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Store className="text-accent h-4 w-4" aria-hidden />
                Sellers
                <Badge variant="secondary" className="ml-auto text-[10px]">
                  {sellers.length}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {sellers.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <Store className="text-muted-foreground/20 h-10 w-10" aria-hidden />
                  <p className="text-muted-foreground text-sm">
                    No seller offers recorded for this product.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {sellers.map((seller) => {
                    const href = parseHttpUrl(seller.url)?.toString() ?? null;
                    const logo = toSafeImageSrc(seller.logo);
                    const price = numberValue(seller.price);
                    const checked = displayDate(seller.lastChecked);
                    const isLowest =
                      price != null &&
                      lowestSellerPrice != null &&
                      Math.abs(price - lowestSellerPrice) < 0.005;

                    return (
                      <div
                        key={`${seller.id}-${seller.name}-${seller.price}-${seller.url}`}
                        className={cn(
                          'rounded-lg border p-3',
                          seller.isPreferred ? 'border-accent/40 bg-accent/5' : 'border-border'
                        )}
                      >
                        <div className="flex flex-wrap items-start gap-3">
                          <div className="bg-surface border-border flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border">
                            {logo ? (
                              <img
                                src={logo}
                                alt=""
                                className="h-full w-full object-contain"
                                loading="lazy"
                              />
                            ) : (
                              <Store className="text-muted-foreground h-4 w-4" aria-hidden />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-foreground text-sm font-semibold">
                                {seller.name}
                              </span>
                              {seller.isPreferred && (
                                <Badge variant="accent" className="text-[9px]">
                                  Preferred
                                </Badge>
                              )}
                              {seller.isVerified && (
                                <Badge variant="success" className="text-[9px]">
                                  Verified
                                </Badge>
                              )}
                              {isLowest && (
                                <Badge variant="success" className="text-[9px]">
                                  Lowest price
                                </Badge>
                              )}
                            </div>
                            <p className="text-muted-foreground mt-1 text-xs">
                              {seller.availability || 'Availability not listed'}
                            </p>
                            {seller.notes && (
                              <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                                {seller.notes}
                              </p>
                            )}
                            <div className="text-muted-foreground mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                              {seller.shipping && (
                                <span>Shipping: {formatMoneyValue(seller.shipping, currency)}</span>
                              )}
                              {seller.tax && (
                                <span>Tax: {formatMoneyValue(seller.tax, currency)}</span>
                              )}
                              {seller.coupon && <span>Coupon: {seller.coupon}</span>}
                              {seller.promoCode && <span>Promo code: {seller.promoCode}</span>}
                              {checked && <span>Last checked {checked}</span>}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-foreground text-base font-semibold">
                              {price != null ? formatPrice(price, { currency }) : 'No price'}
                            </span>
                            {href && (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-accent-text inline-flex items-center gap-1 text-xs hover:underline"
                              >
                                View offer
                                <ExternalLink className="h-3 w-3" aria-hidden />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center gap-2">
                <BarChart3 className="text-accent h-4 w-4" aria-hidden />
                Price history
                <Badge variant="secondary" className="text-[10px]">
                  {historyRows.length}
                </Badge>
                <span className="text-muted-foreground ml-auto text-[11px] font-normal">
                  {historySource}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {historyRows.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <BarChart3 className="text-muted-foreground/20 h-10 w-10" aria-hidden />
                  <p className="text-muted-foreground text-sm">
                    No price history recorded yet. Prices are tracked each time the product is
                    refreshed.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-muted-foreground mb-3 text-xs">
                    {historyRows.length} recorded {historyRows.length === 1 ? 'price' : 'prices'}
                    {historyRange ? ` · ${historyRange}` : ''}
                    {averageRecordedPrice != null
                      ? ` · avg ${formatPrice(averageRecordedPrice, { currency })}`
                      : ''}
                  </p>
                  <div className="border-border max-h-[480px] overflow-auto rounded-lg border">
                    <table className="w-full text-sm">
                      <thead className="bg-surface sticky top-0 z-10">
                        <tr>
                          <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                            Date
                          </th>
                          {showHistorySeller && (
                            <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                              Seller
                            </th>
                          )}
                          <th className="text-muted-foreground px-3 py-2 text-right text-xs font-medium">
                            Price
                          </th>
                          {showHistoryAvailability && (
                            <th className="text-muted-foreground px-3 py-2 text-left text-xs font-medium">
                              Availability
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-border divide-y">
                        {historyRows.map((row, index) => (
                          <tr
                            key={`${row.date}-${row.price}-${row.seller ?? ''}-${index}`}
                            className="hover:bg-surface/50"
                          >
                            <td className="text-muted-foreground px-3 py-2 text-xs whitespace-nowrap">
                              {safeDate(row.date) ?? row.date}
                            </td>
                            {showHistorySeller && (
                              <td className="text-foreground px-3 py-2 text-xs">
                                {row.seller ?? '—'}
                              </td>
                            )}
                            <td className="text-foreground px-3 py-2 text-right font-medium whitespace-nowrap">
                              {formatPrice(row.price, { currency })}
                            </td>
                            {showHistoryAvailability && (
                              <td className="text-muted-foreground px-3 py-2 text-xs">
                                {row.availability ?? '—'}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-muted-foreground mt-3 text-[11px]">
                    {metadataHistory.length > 0
                      ? `Imported price history from ${
                          provider || importedFrom || 'the product source'
                        }. Newer refresh prices are added when they differ.`
                      : 'Prices recorded when the product refreshes.'}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {recentChanges.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Clock className="text-accent h-4 w-4" aria-hidden />
                  Recent changes
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-border divide-y">
                  {recentChanges.map((change) => (
                    <div
                      key={change.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{change.changeType}</Badge>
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

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Clock className="text-accent h-4 w-4" aria-hidden />
                History &amp; import
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-border divide-y">
                <PriceRow
                  label="Created"
                  value={formatDate(itemCreatedAt, { dateStyle: 'medium', timeStyle: 'short' })}
                />
                <PriceRow
                  label="Last updated"
                  value={formatDate(itemUpdatedAt, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                />
                <PriceRow label="Imported from" value={importedFrom || '—'} />
                <PriceRow
                  label="Last synced"
                  value={lastSynced ? (safeDate(lastSynced, true) ?? lastSynced) : '—'}
                />
                <PriceRow label="Provider" value={provider || importedFrom || '—'} />
                {extractionConfidence && (
                  <PriceRow
                    label="Extraction confidence"
                    value={
                      /^\d+(\.\d+)?$/.test(extractionConfidence)
                        ? `${extractionConfidence}%`
                        : extractionConfidence
                    }
                  />
                )}
                <PriceRow
                  label="Product created"
                  value={formatDate(product.createdAt, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                />
                <PriceRow
                  label="Product updated"
                  value={formatDate(product.updatedAt, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                />
                {product.lastFetchedAt && (
                  <PriceRow
                    label="Last fetched"
                    value={formatDate(product.lastFetchedAt, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  />
                )}
                <PriceRow label="Refreshes" value={product.refreshCount} />
                {product.avgConfidence != null && (
                  <PriceRow label="Average confidence" value={`${product.avgConfidence}%`} />
                )}
                {product.lastExtractionMethod && (
                  <PriceRow label="Last extraction" value={product.lastExtractionMethod} />
                )}
              </div>

              {latestJob && (
                <div className="bg-surface mt-3 rounded-lg p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Latest refresh</span>
                    <Badge
                      variant={
                        latestJob.status === 'SUCCESS'
                          ? 'success'
                          : latestJob.status === 'FAILED'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {latestJob.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-1">
                    {latestJob.attempts} {latestJob.attempts === 1 ? 'attempt' : 'attempts'}
                    {latestJob.finishedAt
                      ? ` · ${formatDate(latestJob.finishedAt, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}`
                      : ''}
                  </p>
                  {latestJob.error && (
                    <p className="text-danger mt-1 break-words">{latestJob.error}</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right rail: pricing, personal wishlist data, alert */}
        <div className="flex min-w-0 flex-col gap-6 xl:col-start-2 xl:row-start-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <ReceiptText className="text-accent h-4 w-4" aria-hidden />
                Pricing
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-border divide-y">
                <PriceRow
                  label="Current price"
                  value={currentPrice != null ? formatPrice(currentPrice, { currency }) : '—'}
                />
                <PriceRow
                  label="Original price (MSRP)"
                  value={
                    originalPrice != null ? (
                      <span className="text-muted-foreground line-through">
                        {formatPrice(originalPrice, { currency })}
                      </span>
                    ) : (
                      '—'
                    )
                  }
                />
                {salePrice && (
                  <PriceRow label="Sale price" value={formatMoneyValue(salePrice, currency)} />
                )}
                <PriceRow
                  label="Discount"
                  value={discountPercent != null ? `${discountPercent}%` : '—'}
                />
                <PriceRow
                  label="Deal amount"
                  value={dealAmount != null ? formatPrice(dealAmount, { currency }) : '—'}
                />
                {dealText && <PriceRow label="Deal" value={dealText} />}
                <PriceRow label="Shipping" value={shippingLabel} />
                <PriceRow label="Tax" value={taxLabel} />
                <PriceRow
                  label="Subtotal"
                  value={subtotal != null ? formatPrice(subtotal, { currency }) : '—'}
                />
                <PriceRow
                  label={`Savings${discountPercent != null ? ` (${discountPercent}%)` : ''}`}
                  value={
                    savings != null
                      ? savings > 0
                        ? `-${formatPrice(savings, { currency })}`
                        : formatPrice(savings, { currency })
                      : '—'
                  }
                />
                <PriceRow label="Manual pricing" value={priceLocked ? 'Locked' : 'Automatic'} />
                <PriceRow
                  label="Final total"
                  strong
                  value={finalTotal != null ? formatPrice(finalTotal, { currency }) : '—'}
                />
              </div>

              {(coupon || promoCode) && (
                <div className="bg-surface mt-3 space-y-1 rounded-lg p-3 text-xs">
                  {coupon && (
                    <p>
                      <span className="text-muted-foreground">Coupon:</span>{' '}
                      <span className="text-foreground">{coupon}</span>
                    </p>
                  )}
                  {promoCode && (
                    <p>
                      <span className="text-muted-foreground">Promo code:</span>{' '}
                      <code className="bg-card border-border rounded border px-1.5 py-0.5 font-mono text-[11px]">
                        {promoCode}
                      </code>
                    </p>
                  )}
                </div>
              )}

              {priceLocked && (
                <p className="text-muted-foreground mt-3 flex items-start gap-2 text-[11px] leading-relaxed">
                  <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                  Manual pricing is locked. Automatic price refreshes will not overwrite these
                  values.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <List className="text-accent h-4 w-4" aria-hidden />
                Your wishlist
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {product.wishlistItems.map((item) => {
                const itemMetadata = readMetadata(item.metadata);
                const itemLabels = readList(itemMetadata.customLabels);
                const itemNotes = (item.notes || '').trim();
                const metadataNotes = textValue(itemMetadata.wishlistNotes);
                const itemNeedBy = displayDate(textValue(itemMetadata.needByDate));
                const itemFolder = textValue(itemMetadata.folder);
                const itemSubFolder = textValue(itemMetadata.subFolder);
                const desiredPrice = textValue(itemMetadata.desiredPrice);
                const itemTargetPrice = item.targetPrice != null ? Number(item.targetPrice) : null;
                const itemSavedPrice = item.currentPrice != null ? Number(item.currentPrice) : null;
                const itemOriginalPrice =
                  item.originalPrice != null ? Number(item.originalPrice) : null;
                const itemPurchaseStatus = item.purchased
                  ? 'Purchased'
                  : humanize(textValue(itemMetadata.purchaseStatus) || 'Wanted');

                return (
                  <div key={item.id} className="border-border rounded-lg border p-3">
                    <Link
                      href={`/wishlists/${item.wishlist.id}`}
                      className="text-foreground flex min-w-0 items-center gap-2 text-sm font-medium hover:underline"
                    >
                      <span aria-hidden>{item.wishlist.icon || '📋'}</span>
                      <span className="truncate">{item.wishlist.title}</span>
                      <ChevronRight
                        className="text-muted-foreground ml-auto h-3.5 w-3.5 shrink-0"
                        aria-hidden
                      />
                    </Link>
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
                      <MiniField
                        label="Priority"
                        value={
                          <span className="flex flex-wrap items-center gap-1.5">
                            {priorityText(item.priority)}
                            <WishlistPriorityDisplay value={item.starPriority} showLabel={false} />
                          </span>
                        }
                      />
                      <MiniField label="Quantity" value={item.quantity} />
                      <MiniField
                        label="Desired price"
                        value={
                          desiredPrice
                            ? formatMoneyValue(desiredPrice, item.currency)
                            : itemTargetPrice != null
                              ? formatPrice(itemTargetPrice, { currency: item.currency })
                              : '—'
                        }
                      />
                      <MiniField label="Purchase status" value={itemPurchaseStatus} />
                      <MiniField label="Need by" value={itemNeedBy ?? '—'} />
                      <MiniField label="Folder" value={itemFolder || '—'} />
                      <MiniField label="Sub folder" value={itemSubFolder || '—'} />
                      <MiniField label="Category" value={item.category || '—'} />
                      <MiniField
                        label="Saved price"
                        value={
                          itemSavedPrice != null
                            ? formatPrice(itemSavedPrice, { currency: item.currency })
                            : '—'
                        }
                      />
                      <MiniField
                        label="Original price"
                        value={
                          itemOriginalPrice != null
                            ? formatPrice(itemOriginalPrice, { currency: item.currency })
                            : '—'
                        }
                      />
                      <MiniField label="Availability" value={item.availability || '—'} />
                    </dl>

                    {itemLabels.length > 0 && (
                      <div className="mt-3">
                        <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
                          Custom labels
                        </p>
                        <div className="mt-1">
                          <TagList values={itemLabels} />
                        </div>
                      </div>
                    )}
                    {itemNotes && (
                      <div className="mt-3">
                        <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
                          Notes
                        </p>
                        <p className="text-foreground mt-1 text-xs leading-relaxed whitespace-pre-line">
                          {itemNotes}
                        </p>
                      </div>
                    )}
                    {metadataNotes && metadataNotes !== itemNotes && (
                      <div className="mt-3">
                        <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
                          Wishlist notes
                        </p>
                        <p className="text-foreground mt-1 text-xs leading-relaxed whitespace-pre-line">
                          {metadataNotes}
                        </p>
                      </div>
                    )}
                    {item.purchasedAt && (
                      <p className="text-muted-foreground mt-3 text-[11px]">
                        Purchased {formatDate(item.purchasedAt)}
                      </p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center gap-2">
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
        </div>
      </div>
    </div>
  );
}
