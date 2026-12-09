'use client';

/**
 * ProductEditorDrawer — Full-featured product editor in a right-side drawer.
 *
 * Persists ALL fields via PATCH /api/wishlists/items/[id].
 * Native columns: title, description, url, image, brand, retailer, currentPrice,
 *   originalPrice, dealInfo, currency, priority, quantity, purchased, notes, category.
 * Extended fields stored in `metadata` JSON column.
 */
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type {
  ProductEnrichment,
  ProductEnrichmentResponse,
  ProductMatchConfirmation,
  ProductPricePoint,
} from '@/lib/products/lookup-types';
import { readSpecEntries } from '@/lib/products/specs';
import { toSafeImageSrc } from '@/lib/security/url';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { ProductEditorPreview } from './ProductEditorPreview';
import { ProductMatchNotice } from './ProductMatchNotice';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface Seller {
  id: string;
  name: string;
  logo: string;
  price: string;
  shipping: string;
  tax: string;
  coupon: string;
  promoCode: string;
  url: string;
  availability: string;
  notes: string;
  lastChecked: string;
  isPreferred: boolean;
  isVerified: boolean;
}

export interface SpecField {
  id: string;
  key: string;
  value: string;
  unit: string;
}

export type PricePoint = ProductPricePoint;

export interface ProductEditorData {
  title: string;
  brand: string;
  model: string;
  category: string;
  subCategory: string;
  sku: string;
  upc: string;
  asin: string;
  mpn: string;
  url: string;
  storeUrl: string;
  description: string;
  notes: string;
  tags: string;
  currentPrice: string;
  originalPrice: string;
  salePrice: string;
  dealAmount: string;
  discountPercent: string;
  shippingCost: string;
  tax: string;
  coupon: string;
  promoCode: string;
  finalTotal: string;
  priceLocked: boolean;
  sellers: Seller[];
  images: string[];
  primaryImageIndex: number;
  priority: string;
  quantity: string;
  desiredPrice: string;
  purchaseStatus: string;
  needByDate: string;
  wishlistNotes: string;
  folder: string;
  subFolder: string;
  wishlistCategory: string;
  customLabels: string;
  specs: SpecField[];
  priceHistory: PricePoint[];
  createdAt: string;
  updatedAt: string;
  importedFrom: string;
  lastSynced: string;
  provider: string;
  extractionConfidence: string;
  currency: string;
  rating: number | null;
  reviewCount: number | null;
  priceRange: string;
  serpapiProductId: string;
  serpapiPageToken: string;
}

export interface ProductEditorDrawerProps {
  open: boolean;
  onClose: () => void;
  item: {
    id: string;
    productId?: string | null;
    title: string;
    description: string | null;
    url: string | null;
    image: string | null;
    brand: string | null;
    retailer: string | null;
    currentPrice: string | null;
    originalPrice?: string | null;
    dealInfo?: string | null;
    currency: string;
    priority: string;
    starPriority: number;
    quantity: number;
    purchased: boolean;
    notes: string | null;
    category?: string | null;
  };
  wishlistId: string;
  onSave?: () => void;
  onDelete?: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function buildInitialData(item: ProductEditorDrawerProps['item']): ProductEditorData {
  return {
    title: item.title || '',
    brand: item.brand || '',
    model: '',
    category: item.category || '',
    subCategory: '',
    sku: '',
    upc: '',
    asin: '',
    mpn: '',
    url: item.url || '',
    storeUrl: '',
    description: item.description || '',
    notes: item.notes || '',
    tags: '',
    currentPrice: item.currentPrice || '',
    originalPrice: item.originalPrice || '',
    salePrice: '',
    dealAmount: item.dealInfo || '',
    discountPercent: '',
    shippingCost: '',
    tax: '',
    coupon: '',
    promoCode: '',
    finalTotal: '',
    priceLocked: false,
    sellers: item.retailer
      ? [
          {
            id: '1',
            name: item.retailer,
            logo: '',
            price: item.currentPrice || '',
            shipping: '',
            tax: '',
            coupon: '',
            promoCode: '',
            url: item.url || '',
            availability: 'In Stock',
            notes: '',
            lastChecked: '',
            isPreferred: true,
            isVerified: false,
          },
        ]
      : [],
    images: item.image ? [item.image] : [],
    primaryImageIndex: 0,
    priority: item.priority || 'MEDIUM',
    quantity: String(item.quantity || 1),
    desiredPrice: '',
    purchaseStatus: item.purchased ? 'PURCHASED' : 'WANTED',
    needByDate: '',
    wishlistNotes: item.notes || '',
    folder: '',
    subFolder: '',
    wishlistCategory: item.category || '',
    customLabels: '',
    specs: [],
    priceHistory: [],
    createdAt: '',
    updatedAt: '',
    importedFrom: '',
    lastSynced: '',
    provider: '',
    extractionConfidence: '',
    currency: item.currency || 'USD',
    rating: null,
    reviewCount: null,
    priceRange: '',
    serpapiProductId: '',
    serpapiPageToken: '',
  };
}

/** Merge API response metadata into data state */
function mergeMetadata(base: ProductEditorData, meta: Record<string, unknown>): ProductEditorData {
  const metaSellers = Array.isArray(meta.sellers)
    ? meta.sellers.filter(
        (seller): seller is Seller => Boolean(seller) && typeof seller === 'object'
      )
    : null;
  const metaImages = Array.isArray(meta.images)
    ? meta.images.filter(
        (value): value is string => typeof value === 'string' && value.trim().length > 0
      )
    : null;

  // The native image column is the canonical primary. Imported metadata stores
  // the raw gallery, so putting that first would make every save look like a
  // new image and re-run background removal.
  const storedImage = base.images[0] ?? null;
  const images = storedImage
    ? [storedImage, ...(metaImages ?? []).filter((image) => image !== storedImage)]
    : (metaImages ?? base.images);
  const requestedPrimary =
    typeof meta.primaryImageIndex === 'number' ? Math.trunc(meta.primaryImageIndex) : 0;
  const primaryImageIndex =
    storedImage || images.length === 0
      ? 0
      : Math.min(Math.max(requestedPrimary, 0), images.length - 1);

  return {
    ...base,
    model: (meta.model as string) || base.model,
    subCategory: (meta.subCategory as string) || base.subCategory,
    sku: (meta.sku as string) || base.sku,
    upc: (meta.upc as string) || base.upc,
    asin: (meta.asin as string) || base.asin,
    mpn: (meta.mpn as string) || base.mpn,
    storeUrl: (meta.storeUrl as string) || base.storeUrl,
    tags: (meta.tags as string) || base.tags,
    salePrice: (meta.salePrice as string) || base.salePrice,
    dealAmount: (meta.dealAmount as string) || base.dealAmount,
    discountPercent: (meta.discountPercent as string) || base.discountPercent,
    shippingCost: (meta.shippingCost as string) || base.shippingCost,
    tax: (meta.tax as string) || base.tax,
    coupon: (meta.coupon as string) || base.coupon,
    promoCode: (meta.promoCode as string) || base.promoCode,
    finalTotal: (meta.finalTotal as string) || base.finalTotal,
    priceLocked: (meta.priceLocked as boolean) || base.priceLocked,
    sellers: metaSellers && metaSellers.length > 0 ? metaSellers : base.sellers,
    images,
    primaryImageIndex,
    desiredPrice: (meta.desiredPrice as string) || base.desiredPrice,
    purchaseStatus: (meta.purchaseStatus as string) || base.purchaseStatus,
    needByDate: (meta.needByDate as string) || base.needByDate,
    folder: (meta.folder as string) || base.folder,
    subFolder: (meta.subFolder as string) || base.subFolder,
    wishlistCategory: base.wishlistCategory, // Always from native DB column, not metadata
    wishlistNotes: (meta.wishlistNotes as string) || base.wishlistNotes,
    customLabels: (meta.customLabels as string) || base.customLabels,
    // `specs` is canonical; legacy imported rows used `specifications`.
    specs: readSpecEntries(meta) as SpecField[],
    priceHistory: Array.isArray(meta.priceHistory)
      ? meta.priceHistory.filter(
          (point): point is PricePoint =>
            Boolean(point) &&
            typeof point === 'object' &&
            typeof (point as PricePoint).date === 'string' &&
            typeof (point as PricePoint).price === 'number'
        )
      : base.priceHistory,
    importedFrom: (meta.importedFrom as string) || base.importedFrom,
    lastSynced: (meta.lastSynced as string) || base.lastSynced,
    provider: (meta.provider as string) || base.provider,
    extractionConfidence: (meta.extractionConfidence as string) || base.extractionConfidence,
    currency: typeof meta.currency === 'string' && meta.currency ? meta.currency : base.currency,
    rating: typeof meta.rating === 'number' ? meta.rating : base.rating,
    reviewCount: typeof meta.reviewCount === 'number' ? meta.reviewCount : base.reviewCount,
    priceRange: (meta.priceRange as string) || base.priceRange,
    serpapiProductId: (meta.serpapiProductId as string) || base.serpapiProductId,
    serpapiPageToken: (meta.serpapiPageToken as string) || base.serpapiPageToken,
  };
}

/** Merge a fetched SerpAPI draft without touching personal wishlist fields. */
function applyEnrichment(
  base: ProductEditorData,
  enrichment: ProductEnrichment
): ProductEditorData {
  const previousPrimary = base.images[base.primaryImageIndex] ?? base.images[0] ?? null;
  const keepUploadedPrimary = Boolean(previousPrimary?.startsWith('/uploads/'));
  const fetchedImages = enrichment.images.filter(Boolean);
  const images = keepUploadedPrimary
    ? [previousPrimary!, ...fetchedImages.filter((image) => image !== previousPrimary)]
    : fetchedImages.length > 0
      ? fetchedImages
      : base.images;
  const fetchedTitle = enrichment.title.trim();

  return {
    ...base,
    title: fetchedTitle && fetchedTitle !== 'Product details' ? fetchedTitle : base.title,
    description: enrichment.description ?? base.description,
    brand: enrichment.brand ?? base.brand,
    url: enrichment.url ?? base.url,
    currency: enrichment.currency || base.currency,
    currentPrice: enrichment.currentPrice ?? base.currentPrice,
    originalPrice: enrichment.originalPrice ?? base.originalPrice,
    images,
    primaryImageIndex: 0,
    sellers: enrichment.sellers.length > 0 ? enrichment.sellers : base.sellers,
    specs: enrichment.specs.length > 0 ? enrichment.specs : base.specs,
    priceHistory: enrichment.priceHistory.length > 0 ? enrichment.priceHistory : base.priceHistory,
    rating: enrichment.rating ?? base.rating,
    reviewCount: enrichment.reviewCount ?? base.reviewCount,
    priceRange: enrichment.priceRange ?? base.priceRange,
    serpapiProductId: enrichment.serpapiProductId ?? base.serpapiProductId,
    serpapiPageToken: enrichment.serpapiPageToken ?? base.serpapiPageToken,
    provider: enrichment.provider,
    importedFrom: enrichment.provider === 'URL' ? 'URL' : base.importedFrom || 'SerpAPI',
    lastSynced: new Date().toISOString(),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

export function ProductEditorDrawer({
  open,
  onClose,
  item,
  onSave,
  onDelete,
}: ProductEditorDrawerProps) {
  const [data, setData] = useState<ProductEditorData>(() => buildInitialData(item));
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [isLoading, setIsLoading] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<ProductMatchConfirmation | null>(null);
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [sections, setSections] = useState<Record<string, boolean>>({
    info: true,
    pricing: true,
    priceHistory: true,
    sellers: false,
    images: false,
    wishlist: true,
    specs: false,
    history: false,
  });
  const toast = useToast();
  const savedTimer = useRef<ReturnType<typeof setTimeout>>(null);

  const isDirty = saveStatus === 'unsaved' || saveStatus === 'error';

  // Load full item data from API on open
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadItem = async () => {
      const r = await fetch(`/api/wishlists/items/${item.id}`);
      const res = await r.json();
      if (cancelled) return;
      if (res.success && res.item) {
        const base = buildInitialData({
          ...item,
          title: res.item.title,
          description: res.item.description,
          url: res.item.url,
          image: res.item.image,
          brand: res.item.brand,
          retailer: res.item.retailer,
          currentPrice: res.item.currentPrice,
          originalPrice: res.item.originalPrice,
          dealInfo: res.item.dealInfo,
          priority: res.item.priority,
          quantity: res.item.quantity,
          purchased: res.item.purchased,
          notes: res.item.notes,
          category: res.item.category,
        });
        const merged = mergeMetadata(base, res.item.metadata || {});
        merged.createdAt = res.item.createdAt || '';
        merged.updatedAt = res.item.updatedAt || '';
        // Native DB column is source of truth for category
        if (res.item.category) {
          merged.category = res.item.category;
          merged.wishlistCategory = res.item.category;
        }
        setData(merged);
      }
      setIsLoading(false);
    };
    // Start each open with a clean footer; an aborted request from a previous
    // open must not leave the drawer stuck on "Saving".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaveStatus('idle');
    setError(null);
    setMatch(null);
    setMobilePane('edit');
    setIsLoading(true);
    loadItem().catch(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSection = (key: string) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateField = useCallback(
    <K extends keyof ProductEditorData>(key: K, value: ProductEditorData[K]) => {
      setData((prev) => ({ ...prev, [key]: value }));
      setSaveStatus('unsaved');
    },
    []
  );

  const handleBeforeClose = useCallback((): boolean => {
    if (!isDirty) return true;
    return window.confirm('You have unsaved changes. Discard them?');
  }, [isDirty]);

  // ─── Fetch all product details from SerpAPI ───
  const handleFetchAllInfo = useCallback(async () => {
    if (isEnriching) return;
    if (
      isDirty &&
      !window.confirm('Fetching new details will replace unsaved product changes. Continue?')
    ) {
      return;
    }

    setIsEnriching(true);
    setError(null);
    setMatch(null);
    try {
      const res = await fetch(`/api/wishlists/items/${item.id}/enrich`, {
        method: 'POST',
        signal: AbortSignal.timeout(90_000),
      });
      const result = (await res.json().catch(() => null)) as ProductEnrichmentResponse | null;

      if (!res.ok || !result?.success || !result.enrichment) {
        setError(result?.error || 'Could not fetch product details. Try again shortly.');
        return;
      }

      setData((current) => applyEnrichment(current, result.enrichment!));
      setSaveStatus('unsaved');
      setSections((current) => ({
        ...current,
        sellers: true,
        images: true,
        specs: true,
        priceHistory: true,
      }));
      const confirmation = result.match ?? null;
      setMatch(confirmation);
      if (confirmation?.confirmed) {
        toast.success('Same product confirmed. Review the details, then save.');
      } else if (confirmation?.method === 'url-only') {
        toast.info('Saved URL data loaded. No Google Shopping sellers were added.');
      } else if (confirmation?.method === 'name') {
        toast.warning('Details matched by name. Review the sellers before saving.');
      } else {
        toast.warning('Details fetched, but the Google Shopping match was not confirmed.');
      }
    } catch {
      setError('Could not reach SerpAPI. Check your connection and try again.');
    } finally {
      setIsEnriching(false);
    }
  }, [isDirty, isEnriching, item.id, toast]);

  // ─── Save (persists everything) ───
  const handleSave = useCallback(
    async (closeAfter = false) => {
      if (!data.title.trim()) {
        setError('Product name is required.');
        return;
      }
      setSaveStatus('saving');
      setError(null);

      // Build metadata object with all extended fields
      const metadata = {
        model: data.model,
        subCategory: data.subCategory,
        sku: data.sku,
        upc: data.upc,
        asin: data.asin,
        mpn: data.mpn,
        storeUrl: data.storeUrl,
        tags: data.tags,
        salePrice: data.salePrice,
        dealAmount: data.dealAmount,
        discountPercent: data.discountPercent,
        shippingCost: data.shippingCost,
        tax: data.tax,
        coupon: data.coupon,
        promoCode: data.promoCode,
        finalTotal: data.finalTotal,
        priceLocked: data.priceLocked,
        sellers: data.sellers,
        images: data.images,
        primaryImageIndex: data.primaryImageIndex,
        desiredPrice: data.desiredPrice,
        purchaseStatus: data.purchaseStatus,
        needByDate: data.needByDate,
        folder: data.folder,
        subFolder: data.subFolder,
        wishlistNotes: data.wishlistNotes,
        customLabels: data.customLabels,
        specs: data.specs,
        priceHistory: data.priceHistory,
        priceHistoryAvailable: data.priceHistory.length > 0,
        importedFrom: data.importedFrom,
        lastSynced: data.lastSynced,
        provider: data.provider,
        extractionConfidence: data.extractionConfidence,
        currency: data.currency,
        rating: data.rating,
        reviewCount: data.reviewCount,
        priceRange: data.priceRange,
        serpapiProductId: data.serpapiProductId,
        serpapiPageToken: data.serpapiPageToken,
      };

      // Determine retailer from preferred seller
      const preferredSeller = Array.isArray(data.sellers)
        ? data.sellers.find((s) => s.isPreferred) || data.sellers[0]
        : undefined;

      const body = {
        title: data.title.trim(),
        description: data.description || undefined,
        url: data.url || undefined,
        image:
          data.images.length > 0
            ? data.images[data.primaryImageIndex] || data.images[0]
            : undefined,
        brand: data.brand || undefined,
        retailer: preferredSeller?.name || undefined,
        currentPrice: data.currentPrice || undefined,
        originalPrice: data.originalPrice || undefined,
        dealInfo: data.dealAmount || undefined,
        currency: data.currency || 'USD',
        priority: data.priority,
        quantity: parseInt(data.quantity) || 1,
        purchased: data.purchaseStatus === 'PURCHASED',
        notes: data.wishlistNotes || data.notes || undefined,
        category: data.wishlistCategory || data.category || undefined,
        metadata,
      };

      try {
        const res = await fetch(`/api/wishlists/items/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(60_000),
        });
        const result = await res.json();

        if (!res.ok || !result.success) {
          setError(result.error || 'Failed to save.');
          setSaveStatus('error');
          return;
        }

        setSaveStatus('saved');
        if (savedTimer.current) clearTimeout(savedTimer.current);
        savedTimer.current = setTimeout(() => setSaveStatus('idle'), 2000);
        toast.success('Saved');
        onSave?.();
        if (closeAfter) onClose();
      } catch {
        setError('Save failed or timed out. Please try again.');
        setSaveStatus('error');
      }
    },
    [data, item.id, toast, onSave, onClose]
  );

  // Never leave the footer stuck on "Saving" if an unexpected error happens
  // before the fetch's own try/catch.
  const startSave = useCallback(
    (closeAfter = false) => {
      void handleSave(closeAfter).catch(() => {
        setError('Could not save. Please try again.');
        setSaveStatus('error');
      });
    },
    [handleSave]
  );

  // Ctrl+S keyboard shortcut
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        startSave(false);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, startSave]);

  // ─── Delete ───
  const handleDelete = useCallback(async () => {
    try {
      const res = await fetch(`/api/wishlists/items/${item.id}`, { method: 'DELETE' });
      const result = await res.json();
      if (result.success) {
        toast.success('Product removed');
        onDelete?.();
        onClose();
      } else {
        toast.error('Failed to delete');
      }
    } catch {
      toast.error('Failed to delete product');
    }
  }, [item.id, toast, onDelete, onClose]);

  // ─── Copy Link ───
  const handleCopyLink = useCallback(() => {
    if (!data.url) return;
    navigator.clipboard
      .writeText(data.url)
      .then(() => toast.success('Link copied'))
      .catch(() => toast.error('Could not copy the link'));
  }, [data.url, toast]);

  // ─── Pricing calculations ───

  // ─── Render ───
  return (
    <Drawer
      open={open}
      onClose={onClose}
      onBeforeClose={handleBeforeClose}
      size="full"
      presentation="modal"
      panelClassName="max-w-[100rem]"
      bodyClassName="overflow-hidden"
      title={
        <div className="flex items-center gap-3">
          <span className="truncate">Edit Product</span>
          <SaveStatusBadge status={saveStatus} />
        </div>
      }
      description={data.title || 'New product'}
      footer={
        <DrawerFooter
          saveStatus={saveStatus}
          isEnriching={isEnriching}
          onFetchAll={() => void handleFetchAllInfo()}
          onSave={() => startSave(false)}
          onSaveClose={() => startSave(true)}
          onCancel={() => {
            if (handleBeforeClose()) onClose();
          }}
          onDelete={() => setDeleteConfirm(true)}
        />
      }
    >
      {isLoading ? (
        <div className="flex h-full items-center justify-center py-20">
          <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-col">
          <div className="border-border bg-surface/30 flex items-center gap-1 border-b px-3 py-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePane('edit')}
              aria-pressed={mobilePane === 'edit'}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                mobilePane === 'edit'
                  ? 'bg-accent/15 text-accent-text'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              aria-pressed={mobilePane === 'preview'}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                mobilePane === 'preview'
                  ? 'bg-accent/15 text-accent-text'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden />
              Preview
            </button>
            <span className="text-muted-foreground ml-auto text-[11px]">
              {data.sellers.length} {data.sellers.length === 1 ? 'seller' : 'sellers'}
            </span>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(24rem,0.85fr)]">
            <div
              className={cn(
                'min-h-0 overflow-y-auto',
                mobilePane === 'preview' && 'hidden lg:block'
              )}
            >
              <div className="mx-auto max-w-5xl space-y-3 p-4 sm:p-6">
                {error && (
                  <div className="border-danger/30 bg-danger/5 text-danger flex items-center gap-2 rounded-lg border px-4 py-3 text-sm">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                    <button
                      type="button"
                      onClick={() => setError(null)}
                      className="ml-auto"
                      aria-label="Dismiss error"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <EditorOverview data={data} onCopy={handleCopyLink} />
                {match && <ProductMatchNotice match={match} />}

                <CollapsibleSection
                  title="Product Information"
                  hint="Name, brand, category, URL and description."
                  expanded={sections.info}
                  onToggle={() => toggleSection('info')}
                >
                  <ProductInfoSection
                    data={data}
                    updateField={updateField}
                    productId={item.productId ?? null}
                  />
                </CollapsibleSection>

                <CollapsibleSection
                  title="Pricing"
                  hint="Current price, original price, discounts and total."
                  expanded={sections.pricing}
                  onToggle={() => toggleSection('pricing')}
                >
                  <PricingSection data={data} updateField={updateField} />
                </CollapsibleSection>

                <CollapsibleSection
                  title="Sellers"
                  hint="Every store and offer for this product."
                  expanded={sections.sellers}
                  onToggle={() => toggleSection('sellers')}
                  badge={data.sellers.length > 0 ? String(data.sellers.length) : undefined}
                >
                  <SellersSection data={data} setData={setData} setSaveStatus={setSaveStatus} />
                </CollapsibleSection>

                <CollapsibleSection
                  title="Images"
                  hint="Gallery images and the primary image."
                  expanded={sections.images}
                  onToggle={() => toggleSection('images')}
                  badge={data.images.length > 0 ? String(data.images.length) : undefined}
                >
                  <ImagesSection data={data} setData={setData} setSaveStatus={setSaveStatus} />
                </CollapsibleSection>

                <CollapsibleSection
                  title="Wishlist"
                  hint="Priority, quantity, target price and notes."
                  expanded={sections.wishlist}
                  onToggle={() => toggleSection('wishlist')}
                >
                  <WishlistSection data={data} updateField={updateField} />
                </CollapsibleSection>

                <CollapsibleSection
                  title="Specifications"
                  hint="Technical details and attributes."
                  expanded={sections.specs}
                  onToggle={() => toggleSection('specs')}
                  badge={data.specs.length > 0 ? String(data.specs.length) : undefined}
                >
                  <SpecsSection data={data} setData={setData} setSaveStatus={setSaveStatus} />
                </CollapsibleSection>

                <CollapsibleSection
                  title="Price History"
                  hint="Prices recorded over time."
                  expanded={sections.priceHistory}
                  onToggle={() => toggleSection('priceHistory')}
                  badge={
                    data.priceHistory.length > 0 ? String(data.priceHistory.length) : undefined
                  }
                >
                  <PriceHistorySection
                    points={data.priceHistory}
                    currency={item.currency || 'USD'}
                  />
                </CollapsibleSection>

                <CollapsibleSection
                  title="History & Import"
                  hint="Import source and last sync details."
                  expanded={sections.history}
                  onToggle={() => toggleSection('history')}
                >
                  <HistorySection data={data} />
                </CollapsibleSection>
              </div>
            </div>

            <aside
              aria-label="Live product preview"
              className={cn(
                'border-border bg-surface/20 min-h-0 overflow-y-auto border-l',
                mobilePane === 'edit' && 'hidden lg:block'
              )}
            >
              <ProductEditorPreview data={data} match={match} productId={item.productId ?? null} />
            </aside>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <div className="border-border bg-card w-full max-w-sm rounded-md border p-6 shadow-2xl">
            <h3 className="text-lg font-semibold">Delete Product</h3>
            <p className="text-muted-foreground mt-2 text-sm">
              Are you sure you want to delete &ldquo;{data.title}&rdquo;? This action cannot be
              undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="ghost" size="md" onClick={() => setDeleteConfirm(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="md"
                onClick={() => {
                  setDeleteConfirm(false);
                  handleDelete();
                }}
              >
                Delete Product
              </Button>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Save Status Badge
// ─────────────────────────────────────────────────────────────────────────────

function SaveStatusBadge({ status }: { status: SaveStatus }) {
  if (status === 'idle') return null;
  const config = {
    unsaved: { variant: 'warning' as const, label: 'Unsaved', icon: null },
    saving: { variant: 'accent' as const, label: 'Saving...', icon: Loader2 },
    saved: { variant: 'success' as const, label: 'Saved', icon: Check },
    error: { variant: 'danger' as const, label: 'Error', icon: AlertCircle },
  };
  const c = config[status];
  if (!c) return null;
  return (
    <Badge variant={c.variant} className="gap-1 text-[10px]">
      {c.icon && <c.icon className="h-3 w-3" />}
      {c.label}
    </Badge>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Editor Overview
// ─────────────────────────────────────────────────────────────────────────────

function EditorOverview({ data, onCopy }: { data: ProductEditorData; onCopy: () => void }) {
  const primaryImage = data.images[data.primaryImageIndex] ?? data.images[0] ?? null;
  const image = toSafeImageSrc(primaryImage);
  const currentPrice = data.currentPrice.trim();
  const originalPrice = data.originalPrice.trim();

  return (
    <div className="border-border bg-card flex flex-wrap items-center gap-3 rounded-xl border p-3 sm:p-4">
      <div className="border-border bg-surface flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border">
        {image ? (
          <img src={image} alt="" className="h-full w-full object-contain" />
        ) : (
          <ImageIcon className="text-muted-foreground/30 h-6 w-6" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-[10px] font-medium">Editing product</p>
        <p className="truncate text-sm font-semibold">{data.title.trim() || 'Untitled product'}</p>
        <p className="text-muted-foreground mt-0.5 text-xs">
          {[
            data.brand.trim() || null,
            `${data.sellers.length} ${data.sellers.length === 1 ? 'seller' : 'sellers'}`,
            `${data.images.length} ${data.images.length === 1 ? 'image' : 'images'}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <div className="text-right">
          <p className="text-sm font-semibold">
            {currentPrice ? `${data.currency} ${currentPrice}` : 'No price'}
          </p>
          {originalPrice && (
            <p className="text-muted-foreground text-[11px] line-through">
              {data.currency} {originalPrice}
            </p>
          )}
        </div>
        {data.url && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={onCopy}
            aria-label="Copy product link"
            title="Copy product link"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Collapsible Section
// ─────────────────────────────────────────────────────────────────────────────

function CollapsibleSection({
  title,
  hint,
  expanded,
  onToggle,
  badge,
  children,
}: {
  title: string;
  hint?: string;
  expanded: boolean;
  onToggle: () => void;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-border bg-card/40 overflow-hidden rounded-lg border">
      <button
        type="button"
        onClick={onToggle}
        className="hover:bg-surface/50 flex w-full items-start gap-2 px-4 py-3 text-left transition-colors"
      >
        {expanded ? (
          <ChevronDown className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <ChevronRight className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="text-sm font-semibold">{title}</span>
            {badge && (
              <Badge variant="secondary" className="ml-auto text-[10px]">
                {badge}
              </Badge>
            )}
          </span>
          {hint && (
            <span className="text-muted-foreground mt-0.5 block text-[11px] leading-snug font-normal">
              {hint}
            </span>
          )}
        </span>
      </button>
      {expanded && <div className="border-border border-t px-4 py-4">{children}</div>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Product Info Section
// ─────────────────────────────────────────────────────────────────────────────

type UpdateFn = <K extends keyof ProductEditorData>(key: K, value: ProductEditorData[K]) => void;

function ProductInfoSection({
  data,
  updateField,
  productId,
}: {
  data: ProductEditorData;
  updateField: UpdateFn;
  productId: string | null;
}) {
  const urlInvalid = data.url !== '' && !data.url.startsWith('http');
  const [showAdvanced, setShowAdvanced] = useState(false);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <FieldLabel label="Product Name" required />
        <Input
          aria-label="Product name"
          value={data.title}
          onChange={(e) => updateField('title', e.target.value)}
          placeholder="e.g. NVIDIA RTX 5070 Ti"
          invalid={data.title.length === 0}
        />
      </div>
      <div>
        <FieldLabel label="Brand" />
        <Input
          aria-label="Brand"
          value={data.brand}
          onChange={(e) => updateField('brand', e.target.value)}
          placeholder="e.g. NVIDIA"
        />
      </div>
      <div>
        <FieldLabel label="Category" />
        <Input
          aria-label="Category"
          value={data.category}
          onChange={(e) => {
            updateField('category', e.target.value);
            updateField('wishlistCategory', e.target.value);
          }}
          placeholder="e.g. Graphics Cards"
        />
      </div>
      <div className="sm:col-span-2">
        <FieldLabel label="Product URL" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-48 flex-1">
            <Input
              aria-label="Product URL"
              value={data.url}
              onChange={(e) => updateField('url', e.target.value)}
              type="url"
              placeholder="https://..."
              invalid={urlInvalid}
            />
          </div>
          {productId && (
            <Button asChild variant="secondary" size="sm" className="shrink-0 gap-1.5">
              <Link href={`/products/${productId}`} target="_blank" rel="noopener noreferrer">
                <Eye className="h-3.5 w-3.5" aria-hidden />
                Product View
              </Link>
            </Button>
          )}
        </div>
        {urlInvalid && (
          <p className="text-danger mt-1 text-xs">Must be a valid URL starting with http</p>
        )}
      </div>
      <div className="sm:col-span-2">
        <FieldLabel label="Description" />
        <Textarea
          aria-label="Description"
          value={data.description}
          onChange={(e) => updateField('description', e.target.value)}
          placeholder="Product description..."
          rows={3}
        />
      </div>
      <div className="sm:col-span-2">
        <FieldLabel label="Notes" />
        <Textarea
          aria-label="Notes"
          value={data.notes}
          onChange={(e) => updateField('notes', e.target.value)}
          placeholder="Personal notes..."
          rows={2}
        />
      </div>
      <div className="border-border overflow-hidden rounded-md border sm:col-span-2">
        <button
          type="button"
          onClick={() => setShowAdvanced((value) => !value)}
          aria-expanded={showAdvanced}
          aria-controls="product-info-more"
          className="hover:bg-surface/50 flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors"
        >
          <ChevronDown
            className={cn(
              'text-muted-foreground h-4 w-4 shrink-0 transition-transform',
              !showAdvanced && '-rotate-90'
            )}
          />
          <span className="text-sm font-medium">More details</span>
          <span className="text-muted-foreground ml-auto hidden text-xs sm:inline">
            Model, sub category, SKU, UPC, ASIN, MPN, store URL, tags
          </span>
        </button>
        {showAdvanced && (
          <div
            id="product-info-more"
            className="border-border grid gap-4 border-t p-3 sm:grid-cols-2"
          >
            <div>
              <FieldLabel label="Model" />
              <Input
                aria-label="Model"
                value={data.model}
                onChange={(e) => updateField('model', e.target.value)}
                placeholder="e.g. RTX 5070 Ti"
              />
            </div>
            <div>
              <FieldLabel label="Sub Category" />
              <Input
                aria-label="Sub category"
                value={data.subCategory}
                onChange={(e) => updateField('subCategory', e.target.value)}
                placeholder="e.g. High-End"
              />
            </div>
            <div>
              <FieldLabel label="SKU" />
              <Input
                aria-label="SKU"
                value={data.sku}
                onChange={(e) => updateField('sku', e.target.value)}
                placeholder="Retailer SKU"
                className="font-mono text-sm"
              />
            </div>
            <div>
              <FieldLabel label="UPC" />
              <Input
                aria-label="UPC"
                value={data.upc}
                onChange={(e) => updateField('upc', e.target.value)}
                placeholder="UPC barcode"
                className="font-mono text-sm"
              />
            </div>
            <div>
              <FieldLabel label="ASIN" />
              <Input
                aria-label="ASIN"
                value={data.asin}
                onChange={(e) => updateField('asin', e.target.value)}
                placeholder="Amazon ASIN"
                className="font-mono text-sm"
              />
            </div>
            <div>
              <FieldLabel label="MPN" />
              <Input
                aria-label="MPN"
                value={data.mpn}
                onChange={(e) => updateField('mpn', e.target.value)}
                placeholder="Manufacturer Part #"
                className="font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel label="Store URL" />
              <Input
                aria-label="Store URL"
                value={data.storeUrl}
                onChange={(e) => updateField('storeUrl', e.target.value)}
                type="url"
                placeholder="https://..."
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel label="Tags" />
              <Input
                aria-label="Tags"
                value={data.tags}
                onChange={(e) => updateField('tags', e.target.value)}
                placeholder="Comma-separated tags"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pricing Section (with live calculations)
// ─────────────────────────────────────────────────────────────────────────────

function PricingSection({ data, updateField }: { data: ProductEditorData; updateField: UpdateFn }) {
  // Smart calculator: track last edited field to avoid circular updates
  const handlePriceChange = (field: string, value: string) => {
    updateField(field as keyof ProductEditorData, value);

    const current =
      field === 'currentPrice' ? parseFloat(value) || 0 : parseFloat(data.currentPrice) || 0;
    const original =
      field === 'originalPrice' ? parseFloat(value) || 0 : parseFloat(data.originalPrice) || 0;
    const discount =
      field === 'discountPercent' ? parseFloat(value) || 0 : parseFloat(data.discountPercent) || 0;
    const deal = field === 'dealAmount' ? parseFloat(value) || 0 : parseFloat(data.dealAmount) || 0;

    // Rule 1: Current + Original → calculate Discount % and Deal Amount
    if (field === 'currentPrice' || field === 'originalPrice') {
      const c = field === 'currentPrice' ? parseFloat(value) || 0 : current;
      const o = field === 'originalPrice' ? parseFloat(value) || 0 : original;
      if (o > 0 && c > 0 && o > c) {
        const pct = Math.round(((o - c) / o) * 100);
        const savings = (o - c).toFixed(2);
        updateField('discountPercent', String(pct));
        updateField('dealAmount', savings);
      } else if (o > 0 && c > 0 && o <= c) {
        // Rule 7: no fake discounts
        updateField('discountPercent', '');
        updateField('dealAmount', '');
      }
    }

    // Rule 2: Original + Discount % → calculate Current Price
    if (field === 'discountPercent' && original > 0 && discount > 0) {
      const newCurrent = (original * (1 - discount / 100)).toFixed(2);
      updateField('currentPrice', newCurrent);
      updateField('dealAmount', (original - parseFloat(newCurrent)).toFixed(2));
    }

    // Rule 3: Original + Deal Amount → calculate Current Price
    if (field === 'dealAmount' && original > 0 && deal > 0) {
      const newCurrent = (original - deal).toFixed(2);
      updateField('currentPrice', newCurrent);
      updateField('discountPercent', String(Math.round((deal / original) * 100)));
    }

    // Rule 4: Current + Deal Amount → calculate Original
    if (field === 'dealAmount' && current > 0 && deal > 0 && !original) {
      const newOriginal = (current + deal).toFixed(2);
      updateField('originalPrice', newOriginal);
      updateField('discountPercent', String(Math.round((deal / (current + deal)) * 100)));
    }

    // Rule 5: Current + Discount % → calculate Original
    if (field === 'discountPercent' && current > 0 && discount > 0 && !original) {
      const newOriginal = (current / (1 - discount / 100)).toFixed(2);
      updateField('originalPrice', newOriginal);
      updateField('dealAmount', (parseFloat(newOriginal) - current).toFixed(2));
    }

    // Auto-calculate Final Total
    const shipping = parseFloat(data.shippingCost) || 0;
    const tax = parseFloat(data.tax) || 0;
    const basePrice = field === 'currentPrice' ? parseFloat(value) || 0 : current;
    if (basePrice > 0) {
      updateField('finalTotal', (basePrice + shipping + tax).toFixed(2));
    }
  };

  // Recalculate total when shipping/tax change
  const handleCostChange = (field: string, value: string) => {
    updateField(field as keyof ProductEditorData, value);
    const price = parseFloat(data.currentPrice) || 0;
    const shipping =
      field === 'shippingCost' ? parseFloat(value) || 0 : parseFloat(data.shippingCost) || 0;
    const tax = field === 'tax' ? parseFloat(value) || 0 : parseFloat(data.tax) || 0;
    if (price > 0) {
      updateField('finalTotal', (price + shipping + tax).toFixed(2));
    }
  };

  const priceInvalid =
    data.currentPrice !== '' && (isNaN(Number(data.currentPrice)) || Number(data.currentPrice) < 0);
  const current = parseFloat(data.currentPrice) || 0;
  const original = parseFloat(data.originalPrice) || 0;
  const shipping = parseFloat(data.shippingCost) || 0;
  const tax = parseFloat(data.tax) || 0;
  const savings = original > current && current > 0 ? original - current : 0;
  const savingsPercent = original > 0 && savings > 0 ? Math.round((savings / original) * 100) : 0;
  const total = current + shipping + tax;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel label="Current Price" />
          <Input
            aria-label="Current price"
            value={data.currentPrice}
            onChange={(e) => handlePriceChange('currentPrice', e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
            invalid={priceInvalid}
          />
          {priceInvalid && (
            <p className="text-danger mt-1 text-xs">Price must be a positive number</p>
          )}
        </div>
        <div>
          <FieldLabel label="Original Price (MSRP)" />
          <Input
            aria-label="Original price (MSRP)"
            value={data.originalPrice}
            onChange={(e) => handlePriceChange('originalPrice', e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="MSRP / List Price"
          />
        </div>
        <div>
          <FieldLabel label="Discount %" />
          <Input
            aria-label="Discount percent"
            value={data.discountPercent}
            onChange={(e) => handlePriceChange('discountPercent', e.target.value)}
            type="number"
            min="0"
            max="100"
            placeholder="Auto-calculated"
          />
        </div>
        <div>
          <FieldLabel label="Deal Amount ($)" />
          <Input
            aria-label="Deal amount"
            value={data.dealAmount}
            onChange={(e) => handlePriceChange('dealAmount', e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="Auto-calculated"
          />
        </div>
        <div>
          <FieldLabel label="Shipping" />
          <Input
            aria-label="Shipping"
            value={data.shippingCost}
            onChange={(e) => handleCostChange('shippingCost', e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
          />
        </div>
        <div>
          <FieldLabel label="Tax" />
          <Input
            aria-label="Tax"
            value={data.tax}
            onChange={(e) => handleCostChange('tax', e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
          />
        </div>
        <div>
          <FieldLabel label="Coupon" />
          <Input
            aria-label="Coupon"
            value={data.coupon}
            onChange={(e) => updateField('coupon', e.target.value)}
            placeholder="Coupon description"
          />
        </div>
        <div>
          <FieldLabel label="Promo Code" />
          <Input
            aria-label="Promo code"
            value={data.promoCode}
            onChange={(e) => updateField('promoCode', e.target.value)}
            placeholder="SAVE20"
            className="font-mono"
          />
        </div>
      </div>

      {/* Live Summary */}
      {current > 0 && (
        <div className="bg-surface/50 space-y-1.5 rounded-lg p-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="font-medium tabular-nums">${current.toFixed(2)}</span>
          </div>
          {savings > 0 && (
            <div className="text-success flex justify-between text-sm">
              <span>Savings ({savingsPercent}%)</span>
              <span className="tabular-nums">-${savings.toFixed(2)}</span>
            </div>
          )}
          {shipping > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">+ Shipping</span>
              <span className="tabular-nums">${shipping.toFixed(2)}</span>
            </div>
          )}
          {tax > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">+ Tax</span>
              <span className="tabular-nums">${tax.toFixed(2)}</span>
            </div>
          )}
          <div className="border-border flex justify-between border-t pt-1.5 text-sm font-semibold">
            <span>Final Total</span>
            <span className="tabular-nums">${total.toFixed(2)}</span>
          </div>
        </div>
      )}

      <label className="border-border hover:bg-surface/50 flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors">
        <input
          type="checkbox"
          checked={data.priceLocked}
          onChange={(e) => updateField('priceLocked', e.target.checked)}
          className="border-border h-4 w-4 rounded"
        />
        <div>
          <p className="text-sm font-medium">Lock Manual Pricing</p>
          <p className="text-muted-foreground text-xs">
            Prevent automatic price refreshes from overwriting manual values
          </p>
        </div>
      </label>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sellers Section (full fields)
// ─────────────────────────────────────────────────────────────────────────────

function SellersSection({
  data,
  setData,
  setSaveStatus,
}: {
  data: ProductEditorData;
  setData: React.Dispatch<React.SetStateAction<ProductEditorData>>;
  setSaveStatus: React.Dispatch<React.SetStateAction<SaveStatus>>;
}) {
  const addSeller = () => {
    setData((prev) => ({
      ...prev,
      sellers: [
        ...prev.sellers,
        {
          id: String(Date.now()),
          name: '',
          logo: '',
          price: '',
          shipping: '',
          tax: '',
          coupon: '',
          promoCode: '',
          url: '',
          availability: 'In Stock',
          notes: '',
          lastChecked: '',
          isPreferred: prev.sellers.length === 0,
          isVerified: false,
        },
      ],
    }));
    setSaveStatus('unsaved');
  };

  const removeSeller = (id: string) => {
    setData((prev) => ({ ...prev, sellers: prev.sellers.filter((s) => s.id !== id) }));
    setSaveStatus('unsaved');
  };

  const updateSeller = (id: string, field: keyof Seller, value: string | boolean) => {
    setData((prev) => ({
      ...prev,
      sellers: prev.sellers.map((s) => {
        if (s.id === id) return { ...s, [field]: value };
        if (field === 'isPreferred' && value === true) return { ...s, isPreferred: false };
        return s;
      }),
    }));
    setSaveStatus('unsaved');
  };

  return (
    <div className="space-y-3">
      {data.sellers.map((seller) => (
        <div
          key={seller.id}
          className={cn(
            'space-y-3 rounded-lg border p-3',
            seller.isPreferred ? 'border-accent/40 bg-accent/5' : 'border-border'
          )}
        >
          <div className="flex items-center gap-2">
            <Input
              aria-label="Store name"
              value={seller.name}
              onChange={(e) => updateSeller(seller.id, 'name', e.target.value)}
              placeholder="Store name"
              className="flex-1 font-medium"
            />
            <label className="flex cursor-pointer items-center gap-1.5 text-xs whitespace-nowrap">
              <input
                type="radio"
                name="preferredSeller"
                checked={seller.isPreferred}
                onChange={() => updateSeller(seller.id, 'isPreferred', true)}
                className="h-3 w-3"
              />
              Preferred
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs whitespace-nowrap">
              <input
                type="checkbox"
                checked={seller.isVerified}
                onChange={(e) => updateSeller(seller.id, 'isVerified', e.target.checked)}
                className="h-3 w-3"
              />
              Verified
            </label>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-danger h-7 w-7 p-0"
              onClick={() => removeSeller(seller.id)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Input
              aria-label="Price"
              value={seller.price}
              onChange={(e) => updateSeller(seller.id, 'price', e.target.value)}
              placeholder="Price"
              type="number"
              step="0.01"
            />
            <Input
              aria-label="Shipping"
              value={seller.shipping}
              onChange={(e) => updateSeller(seller.id, 'shipping', e.target.value)}
              placeholder="Shipping"
              type="number"
              step="0.01"
            />
            <Input
              aria-label="Tax"
              value={seller.tax}
              onChange={(e) => updateSeller(seller.id, 'tax', e.target.value)}
              placeholder="Tax"
              type="number"
              step="0.01"
            />
            <Input
              aria-label="Coupon"
              value={seller.coupon}
              onChange={(e) => updateSeller(seller.id, 'coupon', e.target.value)}
              placeholder="Coupon"
            />
            <Input
              aria-label="Promo code"
              value={seller.promoCode}
              onChange={(e) => updateSeller(seller.id, 'promoCode', e.target.value)}
              placeholder="Promo code"
              className="font-mono"
            />
            <Select
              aria-label="Availability"
              value={seller.availability}
              onChange={(e) => updateSeller(seller.id, 'availability', e.target.value)}
            >
              <option value="In Stock">In Stock</option>
              <option value="Out of Stock">Out of Stock</option>
              <option value="Pre-order">Pre-order</option>
              <option value="Backorder">Backorder</option>
              <option value="Unknown">Unknown</option>
            </Select>
          </div>
          <Input
            aria-label="Product URL at this store"
            value={seller.url}
            onChange={(e) => updateSeller(seller.id, 'url', e.target.value)}
            placeholder="Product URL at this store"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              aria-label="Store logo URL"
              value={seller.logo}
              onChange={(e) => updateSeller(seller.id, 'logo', e.target.value)}
              placeholder="Store logo URL (optional)"
            />
            <Input
              aria-label="Last checked"
              value={seller.lastChecked}
              onChange={(e) => updateSeller(seller.id, 'lastChecked', e.target.value)}
              type="date"
              placeholder="Last checked"
            />
          </div>
          <Textarea
            aria-label="Seller notes"
            value={seller.notes}
            onChange={(e) => updateSeller(seller.id, 'notes', e.target.value)}
            placeholder="Seller notes..."
            rows={1}
            className="text-xs"
          />
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" className="gap-2" onClick={addSeller}>
        <Plus className="h-3.5 w-3.5" /> Add Seller
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Images Section
// ─────────────────────────────────────────────────────────────────────────────

function ImagesSection({
  data,
  setData,
  setSaveStatus,
}: {
  data: ProductEditorData;
  setData: React.Dispatch<React.SetStateAction<ProductEditorData>>;
  setSaveStatus: React.Dispatch<React.SetStateAction<SaveStatus>>;
}) {
  const [urlInput, setUrlInput] = useState('');
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const addImage = (url: string) => {
    if (!url.trim()) return;
    setData((prev) => ({ ...prev, images: [...prev.images, url.trim()] }));
    setSaveStatus('unsaved');
    setUrlInput('');
  };

  const removeImage = (index: number) => {
    setData((prev) => {
      const images = prev.images.filter((_, i) => i !== index);
      const primaryImageIndex =
        prev.primaryImageIndex >= images.length ? 0 : prev.primaryImageIndex;
      return { ...prev, images, primaryImageIndex };
    });
    setSaveStatus('unsaved');
  };

  const setPrimary = (index: number) => {
    setData((prev) => ({ ...prev, primaryImageIndex: index }));
    setSaveStatus('unsaved');
  };

  const moveImage = (from: number, to: number) => {
    if (to < 0 || to >= data.images.length) return;
    setData((prev) => {
      const images = [...prev.images];
      const [moved] = images.splice(from, 1);
      images.splice(to, 0, moved);
      let pi = prev.primaryImageIndex;
      if (prev.primaryImageIndex === from) pi = to;
      else if (from < prev.primaryImageIndex && to >= prev.primaryImageIndex) pi--;
      else if (from > prev.primaryImageIndex && to <= prev.primaryImageIndex) pi++;
      return { ...prev, images, primaryImageIndex: pi };
    });
    setSaveStatus('unsaved');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const url = e.dataTransfer.getData('text/plain');
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) addImage(url);
  };

  return (
    <div className="space-y-4">
      {data.images.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {data.images.map((img, i) => (
            <div
              key={`${img}-${i}`}
              className={cn(
                'group relative aspect-square cursor-pointer overflow-hidden rounded-lg border',
                i === data.primaryImageIndex
                  ? 'border-accent ring-accent/30 ring-2'
                  : 'border-border'
              )}
            >
              <img
                src={img}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
                onClick={() => setZoomedImage(img)}
              />
              <div className="absolute inset-0 flex items-center justify-center gap-1 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  type="button"
                  onClick={() => setPrimary(i)}
                  className="rounded bg-white/20 p-1 text-white hover:bg-white/40"
                  title="Set as primary"
                >
                  <ImageIcon className="h-3 w-3" />
                </button>
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => moveImage(i, i - 1)}
                    className="rounded bg-white/20 p-1 text-white hover:bg-white/40"
                    title="Move left"
                  >
                    ←
                  </button>
                )}
                {i < data.images.length - 1 && (
                  <button
                    type="button"
                    onClick={() => moveImage(i, i + 1)}
                    className="rounded bg-white/20 p-1 text-white hover:bg-white/40"
                    title="Move right"
                  >
                    →
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeImage(i)}
                  className="rounded bg-red-500/80 p-1 text-white hover:bg-red-500"
                  title="Remove"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              {i === data.primaryImageIndex && (
                <span className="bg-accent text-accent-foreground absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[9px] font-bold">
                  Primary
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="border-border hover:border-accent/50 flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-6 text-center transition-colors"
      >
        <ImageIcon className="text-muted-foreground h-8 w-8" />
        <p className="text-muted-foreground text-sm">Drag and drop an image URL here</p>
        <div className="flex w-full max-w-sm gap-2">
          <Input
            aria-label="Image URL"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste image URL"
            className="flex-1 text-sm"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addImage(urlInput);
              }
            }}
          />
          <Button type="button" variant="secondary" size="sm" onClick={() => addImage(urlInput)}>
            Add
          </Button>
        </div>
      </div>

      {/* Image zoom modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[60] flex cursor-pointer items-center justify-center bg-black/80"
          onClick={() => setZoomedImage(null)}
        >
          <img
            src={zoomedImage}
            alt="Zoomed"
            className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
          />
          <button
            type="button"
            className="absolute top-4 right-4 text-white"
            onClick={() => setZoomedImage(null)}
          >
            <X className="h-6 w-6" />
          </button>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Wishlist Section
// ─────────────────────────────────────────────────────────────────────────────

function WishlistSection({
  data,
  updateField,
}: {
  data: ProductEditorData;
  updateField: UpdateFn;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <FieldLabel label="Priority" />
        <Select
          aria-label="Priority"
          value={data.priority}
          onChange={(e) => updateField('priority', e.target.value)}
        >
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="CRITICAL">Critical / Must Have</option>
        </Select>
      </div>
      <div>
        <FieldLabel label="Quantity" />
        <Input
          aria-label="Quantity"
          value={data.quantity}
          onChange={(e) => updateField('quantity', e.target.value)}
          type="number"
          min="1"
          max="999"
        />
      </div>
      <div>
        <FieldLabel label="Desired Price" />
        <Input
          aria-label="Desired price"
          value={data.desiredPrice}
          onChange={(e) => updateField('desiredPrice', e.target.value)}
          type="number"
          step="0.01"
          min="0"
          placeholder="Target price"
        />
      </div>
      <div>
        <FieldLabel label="Purchase Status" />
        <Select
          aria-label="Purchase status"
          value={data.purchaseStatus}
          onChange={(e) => updateField('purchaseStatus', e.target.value)}
        >
          <option value="WANTED">Wanted</option>
          <option value="CONSIDERING">Considering</option>
          <option value="DECIDED">Decided</option>
          <option value="ORDERED">Ordered</option>
          <option value="PURCHASED">Purchased</option>
        </Select>
      </div>
      <div>
        <FieldLabel label="Need By Date" />
        <Input
          aria-label="Need by date"
          value={data.needByDate}
          onChange={(e) => updateField('needByDate', e.target.value)}
          type="date"
        />
      </div>
      <div>
        <FieldLabel label="Folder" />
        <Input
          aria-label="Folder"
          value={data.folder}
          onChange={(e) => updateField('folder', e.target.value)}
          placeholder="e.g. PC Build"
        />
      </div>
      <div>
        <FieldLabel label="Sub Folder" />
        <Input
          aria-label="Sub folder"
          value={data.subFolder}
          onChange={(e) => updateField('subFolder', e.target.value)}
          placeholder="e.g. Components"
        />
      </div>
      <div>
        <FieldLabel label="Category" />
        <Input
          aria-label="Category"
          value={data.wishlistCategory}
          onChange={(e) => {
            updateField('wishlistCategory', e.target.value);
            updateField('category', e.target.value);
          }}
          placeholder="e.g. GPU"
        />
      </div>
      <div className="sm:col-span-2">
        <FieldLabel label="Custom Labels" />
        <Input
          aria-label="Custom labels"
          value={data.customLabels}
          onChange={(e) => updateField('customLabels', e.target.value)}
          placeholder="Comma-separated labels"
        />
      </div>
      <div className="sm:col-span-2">
        <FieldLabel label="Wishlist Notes" />
        <Textarea
          aria-label="Wishlist notes"
          value={data.wishlistNotes}
          onChange={(e) => updateField('wishlistNotes', e.target.value)}
          placeholder="Why you want this, alternatives..."
          rows={2}
        />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Specifications Section (with units)
// ─────────────────────────────────────────────────────────────────────────────

function SpecsSection({
  data,
  setData,
  setSaveStatus,
}: {
  data: ProductEditorData;
  setData: React.Dispatch<React.SetStateAction<ProductEditorData>>;
  setSaveStatus: React.Dispatch<React.SetStateAction<SaveStatus>>;
}) {
  const addSpec = () => {
    setData((prev) => ({
      ...prev,
      specs: [...prev.specs, { id: String(Date.now()), key: '', value: '', unit: '' }],
    }));
    setSaveStatus('unsaved');
  };

  const removeSpec = (id: string) => {
    setData((prev) => ({ ...prev, specs: prev.specs.filter((s) => s.id !== id) }));
    setSaveStatus('unsaved');
  };

  const updateSpec = (id: string, field: 'key' | 'value' | 'unit', value: string) => {
    setData((prev) => ({
      ...prev,
      specs: prev.specs.map((s) => (s.id === id ? { ...s, [field]: value } : s)),
    }));
    setSaveStatus('unsaved');
  };

  return (
    <div className="space-y-3">
      {data.specs.length > 0 && (
        <div className="space-y-2">
          <div className="text-muted-foreground grid grid-cols-[1fr_1fr_80px_32px] gap-2 px-1 text-[10px] font-medium">
            <span>Name</span>
            <span>Value</span>
            <span>Unit</span>
            <span />
          </div>
          {data.specs.map((spec) => (
            <div key={spec.id} className="grid grid-cols-[1fr_1fr_80px_32px] items-center gap-2">
              <Input
                aria-label="Specification name"
                value={spec.key}
                onChange={(e) => updateSpec(spec.id, 'key', e.target.value)}
                placeholder="e.g. VRAM"
                className="text-sm"
              />
              <Input
                aria-label="Specification value"
                value={spec.value}
                onChange={(e) => updateSpec(spec.id, 'value', e.target.value)}
                placeholder="e.g. 16"
                className="text-sm"
              />
              <Input
                aria-label="Specification unit"
                value={spec.unit}
                onChange={(e) => updateSpec(spec.id, 'unit', e.target.value)}
                placeholder="GB"
                className="text-sm"
              />
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-danger h-8 w-8 p-0"
                onClick={() => removeSpec(spec.id)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <Button type="button" variant="secondary" size="sm" className="gap-2" onClick={addSpec}>
        <Plus className="h-3.5 w-3.5" /> Add Specification
      </Button>
      {data.specs.length === 0 && (
        <p className="text-muted-foreground text-xs">
          Add custom specs like VRAM: 16 GB, Weight: 2.1 lb, Socket: AM5
        </p>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Price History Section
// ─────────────────────────────────────────────────────────────────────────────

function PriceHistorySection({ points, currency }: { points: PricePoint[]; currency: string }) {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) {
    return (
      <p className="text-muted-foreground text-xs">
        Google did not publish price history for this product. Current seller prices are shown in
        the Sellers section.
      </p>
    );
  }

  const prices = sorted.map((point) => point.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs">
        {sorted.length} recorded price{sorted.length === 1 ? '' : 's'} ·{' '}
        {formatMoney(min, currency)} – {formatMoney(max, currency)}
      </p>
      <div className="border-border max-h-52 overflow-y-auto rounded-lg border">
        <table className="w-full text-left text-xs">
          <thead className="text-muted-foreground bg-surface/60 sticky top-0">
            <tr>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Seller</th>
              <th className="px-3 py-2 text-right font-medium">Price</th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {sorted.map((point, index) => (
              <tr key={`${point.date}-${point.seller ?? ''}-${index}`}>
                <td className="px-3 py-1.5">{formatDate(point.date)}</td>
                <td className="text-muted-foreground px-3 py-1.5">{point.seller || '—'}</td>
                <td className="px-3 py-1.5 text-right font-medium">
                  {formatMoney(point.price, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency || 'USD'} ${value.toFixed(2)}`;
  }
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// ─────────────────────────────────────────────────────────────────────────────
// History Section
// ─────────────────────────────────────────────────────────────────────────────

function HistorySection({ data }: { data: ProductEditorData }) {
  const fields = [
    { label: 'Created', value: data.createdAt ? new Date(data.createdAt).toLocaleString() : '' },
    {
      label: 'Last Updated',
      value: data.updatedAt ? new Date(data.updatedAt).toLocaleString() : '',
    },
    { label: 'Imported From', value: data.importedFrom },
    { label: 'Last Synced', value: data.lastSynced },
    { label: 'Provider', value: data.provider },
    {
      label: 'Extraction Confidence',
      value: data.extractionConfidence ? `${data.extractionConfidence}%` : '',
    },
  ].filter((f) => f.value);

  if (fields.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No history data available yet. Information appears here after the product is synced or
        imported.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {fields.map((f) => (
        <div
          key={f.label}
          className="bg-surface/50 flex items-center justify-between rounded-lg px-3 py-2"
        >
          <span className="text-muted-foreground text-xs font-medium">{f.label}</span>
          <span className="text-sm">{f.value}</span>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared Helpers
// ─────────────────────────────────────────────────────────────────────────────

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <span className="text-foreground mb-1.5 block text-sm font-medium">
      {label}
      {required && <span className="text-danger ml-0.5">*</span>}
    </span>
  );
}

function DrawerFooter({
  saveStatus,
  isEnriching,
  onFetchAll,
  onSave,
  onSaveClose,
  onCancel,
  onDelete,
}: {
  saveStatus: SaveStatus;
  isEnriching: boolean;
  onFetchAll: () => void;
  onSave: () => void;
  onSaveClose: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const isSaving = saveStatus === 'saving';
  const busy = isSaving || isEnriching;
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="danger" size="sm" onClick={onDelete} className="gap-1.5">
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onFetchAll}
          disabled={busy}
          className="gap-1.5"
          title="Fetch gallery, description, sellers, specifications and price history from SerpAPI"
        >
          {isEnriching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {isEnriching ? 'Fetching…' : 'Fetch All Info'}
        </Button>
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="md" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onSave}
          disabled={busy}
          className="gap-2"
        >
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save
        </Button>
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={onSaveClose}
          disabled={busy}
          className="gap-2"
        >
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save & Close
        </Button>
      </div>
    </div>
  );
}
