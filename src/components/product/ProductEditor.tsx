'use client';

/**
 * ProductEditor — the single add/edit form.
 *
 * Used by manual entry, product URL import, product lookup, and the wishlist
 * item drawer. Every value comes from the page, the
 * provider, or the user.
 */
import Link from 'next/link';
import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { escapeHtmlAttribute } from '@/lib/html/text';
import { toSafeImageSrc } from '@/lib/security/url';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ProductEditorDraft {
  title?: string;
  description?: string;
  url?: string;
  image?: string;
  brand?: string;
  retailer?: string;
  currentPrice?: number;
  originalPrice?: number;
  currency?: string;
  dealInfo?: string;
  category?: string;
  sku?: string;
  asin?: string;
  upc?: string;
  mpn?: string;
  notes?: string;
  /** Extended data (sellers, gallery, specs, price history) stored as JSON. */
  metadata?: Record<string, unknown>;
}

export interface ProductEditorProps {
  /** Pre-filled data from an import, lookup result, or existing item. */
  draft?: ProductEditorDraft;
  /** Wishlist ID to save to. */
  wishlistId: string;
  /** Controls save behavior. */
  mode: 'create' | 'edit';
  /** Item ID when editing. */
  itemId?: string;
  /** Called after a successful save. */
  onSave?: () => void;
  /** Called when the user cancels. */
  onCancel?: () => void;
  /** Optional class name. */
  className?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function ProductEditor({
  draft,
  wishlistId,
  mode,
  itemId,
  onSave,
  onCancel,
  className,
}: ProductEditorProps) {
  const [title, setTitle] = useState(draft?.title ?? '');
  const [description, setDescription] = useState(draft?.description ?? '');
  const [url, setUrl] = useState(draft?.url ?? '');
  const [image, setImage] = useState(draft?.image ?? '');
  const [brand, setBrand] = useState(draft?.brand ?? '');
  const [retailer, setRetailer] = useState(draft?.retailer ?? '');
  const [currentPrice, setCurrentPrice] = useState(draft?.currentPrice?.toString() ?? '');
  const [originalPrice, setOriginalPrice] = useState(draft?.originalPrice?.toString() ?? '');
  const [currency, setCurrency] = useState(draft?.currency ?? 'USD');
  const [dealInfo, setDealInfo] = useState(draft?.dealInfo ?? '');
  const [category, setCategory] = useState(draft?.category ?? '');
  const [sku, setSku] = useState(draft?.sku ?? '');
  const [notes, setNotes] = useState(draft?.notes ?? '');

  const [asin] = useState(draft?.asin ?? '');
  const [upc] = useState(draft?.upc ?? '');
  const [mpn] = useState(draft?.mpn ?? '');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{
    id: string;
    title: string;
    canForce: boolean;
  } | null>(null);
  const [success, setSuccess] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const safeImagePreview =
    image.startsWith('https://') ||
    image.startsWith('http://') ||
    image.startsWith('//') ||
    image.startsWith('/uploads/')
      ? toSafeImageSrc(image)
      : null;

  const submit = async (force: boolean) => {
    if (!title.trim()) {
      setError('Product name is required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setDuplicate(null);

    const formData = new FormData();
    formData.set('wishlistId', wishlistId);
    formData.set('title', title.trim());
    if (description) formData.set('description', description);
    if (url) formData.set('url', url);
    if (image) formData.set('image', image);
    if (brand) formData.set('brand', brand);
    if (retailer) formData.set('retailer', retailer);
    if (currentPrice) formData.set('currentPrice', currentPrice);
    if (originalPrice) formData.set('originalPrice', originalPrice);
    formData.set('currency', currency);
    if (dealInfo) formData.set('dealInfo', dealInfo);
    if (category) formData.set('category', category);
    if (sku) formData.set('sku', sku);
    if (notes) formData.set('notes', notes);
    if (asin) formData.set('asin', asin);
    if (upc) formData.set('upc', upc);
    if (mpn) formData.set('mpn', mpn);
    if (draft?.metadata) formData.set('metadata', JSON.stringify(draft.metadata));
    if (itemId) formData.set('itemId', itemId);
    if (force) formData.set('allowDuplicate', 'true');

    try {
      const response = await fetch('/api/wishlists/add-item', {
        method: 'POST',
        body: formData,
      });
      const result = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        duplicate?: { id: string; title: string };
        canForce?: boolean;
      } | null;

      if (!response.ok || !result?.success) {
        if (response.status === 409 && result?.duplicate) {
          setDuplicate({ ...result.duplicate, canForce: result.canForce !== false });
        }
        setError(result?.error || 'Failed to save. Please try again.');
        return;
      }

      setSuccess(true);
      setDuplicate(null);
      onSave?.();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await submit(false);
  };

  if (success) {
    return (
      <div
        className={cn(
          'border-success/30 bg-success/5 flex items-center gap-3 rounded-lg border px-4 py-4',
          className
        )}
      >
        <CheckCircle2 className="text-success h-5 w-5" />
        <div>
          <p className="text-sm font-medium">
            {mode === 'edit' ? 'Product updated!' : 'Product added!'}
          </p>
          <p className="text-muted-foreground text-xs">
            {title} has been {mode === 'edit' ? 'updated in' : 'added to'} your wishlist.
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => {
            setSuccess(false);
            setError(null);
            setDuplicate(null);
            setTitle('');
            setDescription('');
            setUrl('');
            setImage('');
            setBrand('');
            setRetailer('');
            setCurrentPrice('');
            setOriginalPrice('');
            setDealInfo('');
            setCategory('');
            setSku('');
            setNotes('');
          }}
        >
          Add Another
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={cn('flex flex-col gap-4', className)} noValidate>
      {error && (
        <div className="border-danger/30 bg-danger/5 text-danger flex items-start gap-2 rounded-lg border px-4 py-3 text-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p>{error}</p>
            {duplicate && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {duplicate.canForce && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isSubmitting}
                    onClick={() => void submit(true)}
                  >
                    Add anyway
                  </Button>
                )}
                <Button asChild size="sm" variant="ghost">
                  <Link href={`/wishlists/${wishlistId}`}>Open collection</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="pe-title" className="text-sm font-medium">
          Product Name <span className="text-danger">*</span>
        </label>
        <Input
          id="pe-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. NVIDIA RTX 5070 Ti"
          required
        />
      </div>

      {safeImagePreview && (
        <div className="relative w-fit">
          <img
            src={escapeHtmlAttribute(safeImagePreview)}
            alt={title || 'Product'}
            className="border-border h-20 w-20 rounded-lg border object-cover"
          />
          <button
            type="button"
            onClick={() => setImage('')}
            className="bg-danger absolute -top-1.5 -right-1.5 rounded-full p-0.5 text-white"
            aria-label="Remove image"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pe-brand" className="text-sm font-medium">
            Brand
          </label>
          <Input
            id="pe-brand"
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
            placeholder="e.g. Apple, NVIDIA"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pe-category" className="text-sm font-medium">
            Category
          </label>
          <Input
            id="pe-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="e.g. Headphones, GPU"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pe-url" className="text-sm font-medium">
            Product URL
          </label>
          <Input
            id="pe-url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            type="url"
            placeholder="https://..."
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pe-image" className="text-sm font-medium">
            Image URL
          </label>
          <Input
            id="pe-image"
            value={image}
            onChange={(event) => setImage(event.target.value)}
            type="url"
            placeholder="https://..."
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pe-price" className="text-sm font-medium">
            Price
          </label>
          <Input
            id="pe-price"
            value={currentPrice}
            onChange={(event) => setCurrentPrice(event.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pe-retailer" className="text-sm font-medium">
            Retailer
          </label>
          <Input
            id="pe-retailer"
            value={retailer}
            onChange={(event) => setRetailer(event.target.value)}
            placeholder="e.g. Amazon, Best Buy"
          />
        </div>
      </div>

      <div className="border-border rounded-lg border">
        <button
          type="button"
          onClick={() => setShowDetails((value) => !value)}
          aria-expanded={showDetails}
          aria-controls="pe-more-details"
          className="hover:bg-surface/50 flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors"
        >
          <ChevronDown
            className={cn(
              'text-muted-foreground h-4 w-4 shrink-0 transition-transform',
              !showDetails && '-rotate-90'
            )}
          />
          <span className="text-sm font-medium">More details</span>
          <span className="text-muted-foreground ml-auto hidden text-xs sm:inline">
            Description, currency, original price, deal info, SKU, ASIN, UPC
          </span>
        </button>
        {showDetails && (
          <div
            id="pe-more-details"
            className="border-border grid gap-4 border-t p-3 sm:grid-cols-2"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pe-currency" className="text-sm font-medium">
                Currency
              </label>
              <Input
                id="pe-currency"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                maxLength={3}
                placeholder="USD"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pe-original-price" className="text-sm font-medium">
                Original Price
              </label>
              <Input
                id="pe-original-price"
                value={originalPrice}
                onChange={(event) => setOriginalPrice(event.target.value)}
                type="number"
                step="0.01"
                min="0"
                placeholder="MSRP/list price"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pe-deal" className="text-sm font-medium">
                Deal Info
              </label>
              <Input
                id="pe-deal"
                value={dealInfo}
                onChange={(event) => setDealInfo(event.target.value)}
                placeholder="e.g. $50 off coupon"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pe-sku" className="text-sm font-medium">
                SKU
              </label>
              <Input
                id="pe-sku"
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pe-asin" className="text-sm font-medium">
                ASIN
              </label>
              <Input
                id="pe-asin"
                value={asin}
                readOnly
                className={asin ? 'bg-muted' : ''}
                placeholder="Amazon ASIN"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pe-upc" className="text-sm font-medium">
                UPC
              </label>
              <Input
                id="pe-upc"
                value={upc}
                readOnly
                className={upc ? 'bg-muted' : ''}
                placeholder="Optional"
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="pe-desc" className="text-sm font-medium">
                Description
              </label>
              <Textarea
                id="pe-desc"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Product description..."
                rows={2}
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="pe-notes" className="text-sm font-medium">
          Personal Notes
        </label>
        <Textarea
          id="pe-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Why you want this, alternatives, etc."
          rows={2}
        />
      </div>

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={isSubmitting} size="sm" className="gap-2">
          {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {isSubmitting ? 'Saving...' : mode === 'edit' ? 'Update Product' : 'Add to Wishlist'}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
