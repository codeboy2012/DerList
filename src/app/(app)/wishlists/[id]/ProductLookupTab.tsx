'use client';

/**
 * Product Lookup — SearchOS discovery plus SerpAPI catalogue data.
 *
 * SerpAPI's Google Shopping search resolves the catalogue match first, and the
 * selected product is expanded with its gallery, every seller and Google's
 * price history when available. SearchOS web discovery is only a fallback when
 * Google Shopping returns no products. The normal ProductEditor review is still
 * the only way an item is saved.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  History,
  List,
  Loader2,
  MessageSquareText,
  Package,
  Search,
  Star,
  Store,
  TrendingDown,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import type {
  ExistingImportItem,
  LookupProduct,
  LookupResponse,
  LookupWebResult,
  ProductDetail,
  ProductDetailResponse,
  ProductPricePoint,
  ProductSeller,
} from '@/lib/products/lookup-types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ProductEditor } from '@/components/product';

interface ProductLookupTabProps {
  wishlistId: string;
  wishlistTitle: string;
  existingItems: ExistingImportItem[];
}

function normalizeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return `${parsed.hostname.toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return null;
  }
}

function isDuplicate(
  product: { title: string; url: string | null },
  existingItems: ExistingImportItem[]
): boolean {
  const productUrl = normalizeUrl(product.url);
  const title = product.title.trim().toLowerCase();
  return existingItems.some((item) => {
    if (productUrl && normalizeUrl(item.url) === productUrl) return true;
    return title.length >= 5 && item.title.trim().toLowerCase() === title;
  });
}

function money(value: number | null | undefined, currency: string): string {
  if (value == null || !Number.isFinite(value)) return '—';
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

function shortDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function ratingLabel(rating: number | null, reviews: number | null): string | null {
  if (rating == null) return null;
  return reviews != null ? `${rating.toFixed(1)} (${reviews.toLocaleString()})` : rating.toFixed(1);
}

export function ProductLookupTab({
  wishlistId,
  wishlistTitle,
  existingItems,
}: ProductLookupTabProps) {
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  const [products, setProducts] = useState<LookupProduct[]>([]);
  const [webResults, setWebResults] = useState<LookupWebResult[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [tookMs, setTookMs] = useState<number | null>(null);
  const [serpapiConfigured, setSerpapiConfigured] = useState(true);
  const [searchosConfigured, setSearchosConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const [selected, setSelected] = useState<LookupProduct | null>(null);
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [selectedSellerIndex, setSelectedSellerIndex] = useState(-1);

  const [review, setReview] = useState<{
    product: LookupProduct;
    detail: ProductDetail | null;
    sellerIndex: number | null;
  } | null>(null);

  // Query suggestions are best-effort and never block the search itself.
  useEffect(() => {
    const trimmed = query.trim();
    if (!suggestionsOpen || trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/searchos/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = (await response.json().catch(() => null)) as {
          success?: boolean;
          suggestions?: unknown;
        } | null;
        if (controller.signal.aborted || !response.ok || !data?.success) return;
        if (!Array.isArray(data.suggestions)) return;
        setSuggestions(data.suggestions.filter((item): item is string => typeof item === 'string'));
        setActiveSuggestion(-1);
      } catch {
        // Suggestions are optional.
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, suggestionsOpen]);

  const runSearch = async (searchQuery: string) => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    setQuery(trimmed);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setActiveSuggestion(-1);
    setIsLoading(true);
    setError(null);
    setSearched(true);
    setSelected(null);
    setDetail(null);
    setReview(null);

    try {
      const response = await fetch(`/api/products/lookup?q=${encodeURIComponent(trimmed)}`);
      const data = (await response.json().catch(() => null)) as LookupResponse | null;

      if (!data) {
        setProducts([]);
        setWebResults([]);
        setError('Product lookup could not be read. Try again.');
        return;
      }

      setProducts(data.products ?? []);
      setWebResults(data.webResults ?? []);
      setProviders(data.providers ?? []);
      setTookMs(data.tookMs ?? null);
      setSerpapiConfigured(data.serpapiConfigured ?? false);
      setSearchosConfigured(data.searchosConfigured ?? false);

      if (!data.success) {
        setError(data.error || 'Product lookup failed. Try again.');
      } else if (data.warning) {
        setError(data.warning);
      }
    } catch {
      setProducts([]);
      setWebResults([]);
      setError('Product lookup could not be reached. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const openProduct = async (product: LookupProduct) => {
    setSelected(product);
    setDetail(null);
    setDetailError(null);
    setActiveImage(0);
    setSelectedSellerIndex(-1);

    if (!product.productId && !product.pageToken) {
      setReview({ product, detail: null, sellerIndex: null });
      return;
    }

    setDetailLoading(true);
    try {
      const params = new URLSearchParams();
      if (product.productId) params.set('productId', product.productId);
      if (product.pageToken) params.set('pageToken', product.pageToken);
      const response = await fetch(`/api/products/detail?${params.toString()}`);
      const data = (await response.json().catch(() => null)) as ProductDetailResponse | null;

      if (!response.ok || !data?.success || !data.detail) {
        setDetailError(data?.error || 'Could not load sellers and price history for this product.');
        return;
      }
      setDetail(data.detail);
      setSelectedSellerIndex(cheapestSellerIndex(data.detail.sellers));
    } catch {
      setDetailError('Could not load sellers and price history for this product.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runSearch(query);
  };

  const applySuggestion = (text: string) => {
    setQuery(text);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setActiveSuggestion(-1);
    void runSearch(text);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setSuggestionsOpen(false);
      return;
    }
    if (!suggestionsOpen || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestion((current) => (current + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestion((current) => (current - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter' && activeSuggestion >= 0) {
      // Only an explicitly highlighted suggestion replaces the typed query.
      // Plain Enter submits exactly what the user typed instead of silently
      // searching the first suggestion that happened to appear.
      const suggestion = suggestions[activeSuggestion];
      if (suggestion) {
        event.preventDefault();
        applySuggestion(suggestion);
      }
    }
  };

  const reviewDraft = useMemo(() => {
    if (!review) return null;
    const { product, detail: full } = review;
    const sellers = full?.sellers ?? [];
    const cheapestIndex = cheapestSellerIndex(sellers);
    const preferredIndex =
      review.sellerIndex != null && review.sellerIndex >= 0 && review.sellerIndex < sellers.length
        ? review.sellerIndex
        : cheapestIndex;
    const preferred = preferredIndex >= 0 ? sellers[preferredIndex] : null;

    const metadata: Record<string, unknown> = {
      provider: 'SerpAPI',
      serpapiProductId: full?.productId ?? product.productId,
      images: full?.images?.length ? full.images : product.images,
      primaryImageIndex: 0,
      sellers: sellers.map((seller, index) => ({
        id: String(index + 1),
        name: seller.name,
        url: seller.link ?? '',
        price: seller.price != null ? String(seller.price) : '',
        shipping: seller.shipping ?? '',
        availability: seller.availability ?? 'Unknown',
        isPreferred: index === preferredIndex,
        isVerified: true,
        notes: seller.title ?? '',
      })),
      specs: (full?.attributes ?? []).map((attribute, index) => ({
        id: String(index + 1),
        key: attribute.name,
        value: attribute.value,
        unit: '',
      })),
      priceHistory: full?.priceHistory ?? [],
      priceHistoryAvailable: full?.priceHistoryAvailable ?? false,
    };

    return {
      title: full?.title ?? product.title,
      description: full?.description ?? product.snippet ?? undefined,
      url: preferred?.link ?? full?.url ?? product.url ?? undefined,
      image: full?.images?.[0] ?? product.image ?? undefined,
      brand: full?.brand ?? undefined,
      retailer: preferred?.name ?? product.retailer ?? undefined,
      currentPrice: preferred?.price ?? full?.price ?? product.price ?? undefined,
      originalPrice: product.oldPrice ?? undefined,
      currency: preferred?.currency ?? full?.currency ?? product.currency ?? 'USD',
      metadata,
    };
  }, [review]);

  if (review && reviewDraft) {
    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-foreground text-sm font-medium">Review selected product</h3>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {review.detail?.sellers.length
                ? `${review.detail.sellers.length} sellers found. `
                : ''}
              Confirm the match before adding it to {wishlistTitle}.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setReview(null);
              setSelected(review.product);
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
        </div>

        <ProductEditor
          draft={reviewDraft}
          wishlistId={wishlistId}
          mode="create"
          onSave={() => router.refresh()}
          onCancel={() => setReview(null)}
        />
      </div>
    );
  }

  if (selected) {
    return (
      <ProductDetailView
        product={selected}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        activeImage={activeImage}
        onActiveImage={setActiveImage}
        selectedSellerIndex={selectedSellerIndex}
        onSelectSeller={setSelectedSellerIndex}
        onBack={() => setSelected(null)}
        onReview={() =>
          setReview({
            product: selected,
            detail,
            sellerIndex: selectedSellerIndex >= 0 ? selectedSellerIndex : null,
          })
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="product-lookup-query" className="text-foreground text-sm font-medium">
          Search for a product
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Input
              id="product-lookup-query"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSuggestions([]);
                setActiveSuggestion(-1);
                setSuggestionsOpen(true);
              }}
              onFocus={() => setSuggestionsOpen(true)}
              onBlur={() => {
                window.setTimeout(() => setSuggestionsOpen(false), 120);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="e.g. Sony WH-1000XM6, Keychron Q1 Pro, RTX 5070 Ti"
              autoComplete="off"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen && suggestions.length > 0}
              aria-controls="product-lookup-suggestions"
              className="w-full"
            />

            {suggestionsOpen && query.trim().length >= 2 && suggestions.length > 0 && (
              <div
                id="product-lookup-suggestions"
                role="listbox"
                aria-label="Product search suggestions"
                className="border-border bg-card absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border shadow-lg"
              >
                {suggestions.map((suggestion, index) => (
                  <button
                    key={suggestion}
                    type="button"
                    role="option"
                    aria-selected={index === activeSuggestion}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      applySuggestion(suggestion);
                    }}
                    className={cn(
                      'hover:bg-surface flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors',
                      index === activeSuggestion && 'bg-surface text-foreground'
                    )}
                  >
                    <Search className="text-muted-foreground h-3 w-3 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{suggestion}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button
            type="submit"
            disabled={isLoading || query.trim().length < 2}
            className="shrink-0"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {isLoading ? 'Searching…' : 'Search'}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          SearchOS finds the product, then SerpAPI pulls its details, images, every seller and price
          history.
        </p>
      </form>

      {!serpapiConfigured && (
        <div className="border-warning/30 bg-warning/5 rounded-lg border p-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="text-warning mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <p className="text-warning text-sm font-medium">
                Connect SerpAPI to pull product data
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                SearchOS can still find product pages, but SerpAPI supplies images, all sellers and
                price history.
              </p>
              <Button asChild variant="secondary" size="sm" className="mt-2">
                <Link href="/settings/providers">Open provider settings</Link>
              </Button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="border-danger/30 bg-danger/5 rounded-lg border p-3">
          <div className="text-danger flex items-start gap-2 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {!error && searched && !isLoading && products.length === 0 && webResults.length === 0 && (
        <div className="border-border rounded-lg border border-dashed p-6 text-center">
          <Package className="text-muted-foreground/50 mx-auto h-7 w-7" />
          <p className="text-foreground mt-2 text-sm font-medium">No matching products</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Try a more specific model name, or switch to Product URL and paste the product page.
          </p>
        </div>
      )}

      {products.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-muted-foreground text-xs">
              {products.length} product{products.length === 1 ? '' : 's'}
              {tookMs != null ? ` in ${(tookMs / 1000).toFixed(2)}s` : ''}
            </p>
            {providers.slice(0, 4).map((provider) => (
              <Badge key={provider} variant="secondary">
                {provider === 'searchos'
                  ? 'SearchOS'
                  : provider === 'serpapi'
                    ? 'SerpAPI'
                    : provider === 'brave'
                      ? 'Brave'
                      : provider}
              </Badge>
            ))}
            {searchosConfigured && <Badge variant="success">SearchOS live</Badge>}
          </div>

          <div className="max-h-[30rem] space-y-2 overflow-y-auto pr-1">
            {products.map((product, index) => {
              const duplicate = isDuplicate(product, existingItems);
              const rating = ratingLabel(product.rating, product.reviewCount);
              return (
                <button
                  key={`${product.productId ?? product.title}-${index}`}
                  type="button"
                  onClick={() => void openProduct(product)}
                  className="border-border bg-card hover:border-accent/50 hover:bg-surface/60 flex w-full min-w-0 items-start gap-3 rounded-lg border p-3 text-left transition-colors"
                >
                  {product.image ? (
                    <img
                      src={product.image}
                      alt=""
                      className="border-border h-16 w-16 shrink-0 rounded border object-contain"
                    />
                  ) : (
                    <div className="bg-surface border-border flex h-16 w-16 shrink-0 items-center justify-center rounded border">
                      <Package className="text-muted-foreground h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-foreground min-w-0 flex-1 truncate text-sm font-medium">
                        {product.title}
                      </p>
                      {duplicate && <Badge variant="warning">Possible duplicate</Badge>}
                      {product.tag && <Badge variant="secondary">{product.tag}</Badge>}
                    </div>

                    <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      {product.retailer && <span>{product.retailer}</span>}
                      {product.price != null && (
                        <span className="text-foreground font-medium">
                          {money(product.price, product.currency)}
                        </span>
                      )}
                      {product.oldPrice != null && product.oldPrice > (product.price ?? 0) && (
                        <span className="line-through">
                          {money(product.oldPrice, product.currency)}
                        </span>
                      )}
                      {rating && (
                        <span className="flex items-center gap-0.5">
                          <Star className="h-3 w-3 fill-current" />
                          {rating}
                        </span>
                      )}
                    </div>

                    {product.snippet && (
                      <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
                        {product.snippet}
                      </p>
                    )}
                  </div>

                  <span className="text-muted-foreground mt-1 flex shrink-0 items-center gap-1 text-[10px]">
                    <Store className="h-3 w-3" />
                    Sellers
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {webResults.length > 0 && products.length === 0 && (
        <details className="border-border rounded-lg border" open>
          <summary className="text-foreground cursor-pointer px-3 py-2.5 text-sm font-medium">
            Web results from {searchosConfigured ? 'SearchOS' : 'web search'} ({webResults.length})
          </summary>
          <div className="border-border divide-border divide-y border-t">
            {webResults.map((result) => {
              const duplicate = isDuplicate(
                { title: result.title, url: result.url },
                existingItems
              );
              return (
                <div key={result.url} className="flex min-w-0 items-start gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-foreground truncate text-xs font-medium">{result.title}</p>
                      {duplicate && <Badge variant="warning">Possible duplicate</Badge>}
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-[11px]">{result.domain}</p>
                    {result.snippet && (
                      <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
                        {result.snippet}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-[11px]">
                      <a href={result.url} target="_blank" rel="noreferrer">
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      onClick={() =>
                        setReview({
                          product: {
                            productId: null,
                            pageToken: null,
                            title: result.title,
                            url: result.url,
                            image: null,
                            images: [],
                            price: null,
                            oldPrice: null,
                            currency: 'USD',
                            retailer: result.domain,
                            rating: null,
                            reviewCount: null,
                            snippet: result.snippet,
                            tag: null,
                          },
                          detail: null,
                          sellerIndex: null,
                        })
                      }
                    >
                      Use page
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      )}
    </div>
  );
}

function cheapestSellerIndex(sellers: ProductSeller[]): number {
  return sellers.reduce(
    (best, seller, index) =>
      seller.price != null &&
      (best === -1 || seller.price < (sellers[best]?.price ?? Number.POSITIVE_INFINITY))
        ? index
        : best,
    -1
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Product detail
// ─────────────────────────────────────────────────────────────────────────────

function ProductDetailView({
  product,
  detail,
  loading,
  error,
  activeImage,
  selectedSellerIndex,
  onActiveImage,
  onSelectSeller,
  onBack,
  onReview,
}: {
  product: LookupProduct;
  detail: ProductDetail | null;
  loading: boolean;
  error: string | null;
  activeImage: number;
  selectedSellerIndex: number;
  onActiveImage: (index: number) => void;
  onSelectSeller: (index: number) => void;
  onBack: () => void;
  onReview: () => void;
}) {
  const images = detail?.images?.length ? detail.images : product.images;
  const image = images[activeImage] ?? product.image;
  const rating = ratingLabel(
    detail?.rating ?? product.rating,
    detail?.reviewCount ?? product.reviewCount
  );
  const sellers = detail?.sellers ?? [];
  const bestSellerIndex = cheapestSellerIndex(sellers);
  const selectedSeller = selectedSellerIndex >= 0 ? (sellers[selectedSellerIndex] ?? null) : null;
  const price = selectedSeller?.price ?? detail?.price ?? product.price;
  const originalPrice = selectedSeller?.originalPrice ?? product.oldPrice;
  const currency = selectedSeller?.currency ?? detail?.currency ?? product.currency;
  const productUrl = selectedSeller?.link ?? detail?.url ?? product.url;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-foreground text-sm font-medium">Product details</h3>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {sellers.length > 0
              ? `SerpAPI found ${sellers.length} seller${sellers.length === 1 ? '' : 's'}.`
              : 'Product data from SerpAPI.'}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to results
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <div className="space-y-2">
          <div className="border-border bg-surface/50 flex aspect-square items-center justify-center overflow-hidden rounded-lg border">
            {image ? (
              <img src={image} alt="" className="h-full w-full object-contain" />
            ) : (
              <Package className="text-muted-foreground h-10 w-10" />
            )}
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-4 gap-1.5">
              {images.map((entry, index) => (
                <button
                  key={`${entry}-${index}`}
                  type="button"
                  onClick={() => onActiveImage(index)}
                  className={cn(
                    'border-border overflow-hidden rounded border',
                    index === activeImage && 'ring-accent ring-2'
                  )}
                  aria-label={`View image ${index + 1}`}
                >
                  <img src={entry} alt="" className="aspect-square h-full w-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <h2 className="text-foreground text-base leading-snug font-semibold">
            {detail?.title ?? product.title}
          </h2>
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {detail?.brand && (
              <span>
                Brand: <span className="text-foreground">{detail.brand}</span>
              </span>
            )}
            {rating && (
              <span className="flex items-center gap-0.5">
                <Star className="h-3 w-3 fill-current" />
                {rating}
              </span>
            )}
            {detail?.priceRange && <span>Range {detail.priceRange}</span>}
            {sellers.length > 0 && <span>{sellers.length} sellers</span>}
          </div>

          {price != null && (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
                Current price
              </span>
              <p className="text-foreground text-lg font-semibold">{money(price, currency)}</p>
              {originalPrice != null && originalPrice > price && (
                <span className="text-muted-foreground text-[11px]">
                  was <span className="line-through">{money(originalPrice, currency)}</span>
                </span>
              )}
            </div>
          )}

          {detail?.description && (
            <div className="space-y-1">
              <h3 className="text-foreground text-xs font-medium">Description</h3>
              <p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-line">
                {detail.description}
              </p>
            </div>
          )}

          {detail?.attributes && detail.attributes.length > 0 && (
            <div className="space-y-1 pt-1">
              <h3 className="text-foreground flex items-center gap-1.5 text-xs font-medium">
                <List className="text-muted-foreground h-3.5 w-3.5" aria-hidden />
                Specifications ({detail.attributes.length})
              </h3>
              <dl className="grid gap-1 text-xs sm:grid-cols-2">
                {detail.attributes.map((attribute) => (
                  <div key={attribute.name} className="flex min-w-0 gap-1.5">
                    <dt className="text-muted-foreground shrink-0">{attribute.name}:</dt>
                    <dd className="text-foreground break-words">{attribute.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" onClick={onReview} className="gap-2">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Review &amp; add
            </Button>
            {productUrl && (
              <Button asChild variant="ghost" size="sm">
                <a href={productUrl} target="_blank" rel="noreferrer">
                  Open product page
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>

      {loading && (
        <div className="border-border flex items-center gap-2 rounded-lg border px-3 py-2.5">
          <Loader2 className="text-accent h-4 w-4 animate-spin" />
          <span className="text-muted-foreground text-xs">Loading sellers and price history…</span>
        </div>
      )}

      {error && (
        <div className="border-danger/30 bg-danger/5 rounded-lg border p-3">
          <div className="text-danger flex items-start gap-2 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {!loading && sellers.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-foreground flex items-center gap-1.5 text-sm font-medium">
            <Store className="text-muted-foreground h-4 w-4" />
            All sellers ({sellers.length})
          </h4>
          <p className="text-muted-foreground text-[11px]">
            Stores are sorted by lowest price. The lowest-priced real store is selected by default;
            marketplace sellers are excluded.
          </p>
          <div className="border-border overflow-hidden rounded-lg border">
            <div className="text-muted-foreground bg-surface/60 hidden grid-cols-[1fr_6rem_7rem_1fr_2rem] gap-2 px-3 py-2 text-[10px] font-medium tracking-wide uppercase sm:grid">
              <span>Seller</span>
              <span>Price</span>
              <span>Shipping</span>
              <span>Availability</span>
              <span />
            </div>
            <div className="divide-border divide-y">
              {sellers.map((seller, index) => (
                <div
                  key={`${seller.name}-${index}`}
                  className={cn(
                    'grid grid-cols-1 items-center gap-x-2 gap-y-1 px-3 py-2.5 text-xs sm:grid-cols-[1fr_6rem_7rem_1fr_2rem]',
                    index === selectedSellerIndex && 'bg-accent/5'
                  )}
                >
                  <label className="flex min-w-0 cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="selected-seller"
                      checked={index === selectedSellerIndex}
                      onChange={() => onSelectSeller(index)}
                      className="h-3.5 w-3.5 shrink-0"
                      aria-label={`Choose ${seller.name}${seller.price != null ? ` at ${money(seller.price, seller.currency)}` : ''}`}
                    />
                    {seller.logo ? (
                      <img src={seller.logo} alt="" className="h-5 w-5 shrink-0 rounded" />
                    ) : (
                      <Store className="text-muted-foreground h-4 w-4 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-foreground truncate font-medium">{seller.name}</p>
                      {seller.title && (
                        <p className="text-muted-foreground truncate text-[10px]">{seller.title}</p>
                      )}
                    </div>
                    {index === bestSellerIndex && (
                      <Badge variant="success" className="shrink-0">
                        Lowest
                      </Badge>
                    )}
                  </label>
                  <span className="flex flex-col">
                    <span className="text-foreground font-medium">
                      {money(seller.price ?? seller.total, seller.currency)}
                    </span>
                    {seller.originalPrice != null &&
                      seller.price != null &&
                      seller.originalPrice > seller.price && (
                        <span className="text-muted-foreground text-[10px] line-through">
                          {money(seller.originalPrice, seller.currency)}
                        </span>
                      )}
                  </span>
                  <span className="text-muted-foreground">{seller.shipping || '—'}</span>
                  <span className="text-muted-foreground">{seller.availability || '—'}</span>
                  <span>
                    {seller.link && (
                      <a
                        href={seller.link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent inline-flex items-center gap-0.5 hover:underline"
                        aria-label={`Open ${seller.name}`}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {!loading &&
        detail &&
        (detail.rating != null || detail.reviews.length > 0 || detail.ratings.length > 0) && (
          <section className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-foreground flex items-center gap-1.5 text-sm font-medium">
                <MessageSquareText className="text-muted-foreground h-4 w-4" />
                Reviews
              </h4>
              {detail.reviewCount != null && (
                <span className="text-muted-foreground text-[11px]">
                  {detail.reviewCount.toLocaleString()} total
                </span>
              )}
            </div>

            <div className="border-border bg-surface/40 grid gap-4 rounded-lg border p-3 sm:grid-cols-[12rem_1fr]">
              <div className="space-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-foreground text-2xl font-bold">
                    {detail.rating != null ? detail.rating.toFixed(1) : '—'}
                  </span>
                  <span className="text-muted-foreground text-xs">out of 5</span>
                </div>
                {detail.rating != null && <Stars rating={detail.rating} />}
                <RatingsBreakdown ratings={detail.ratings} />
                {detail.reviews.length > 0 && detail.reviewCount != null && (
                  <p className="text-muted-foreground text-[10px]">
                    Showing {detail.reviews.length} of {detail.reviewCount.toLocaleString()}{' '}
                    reviews.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                {detail.reviews.length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    No review text was published for this product.
                  </p>
                ) : (
                  detail.reviews.map((review, index) => (
                    <article
                      key={`${review.author ?? 'review'}-${index}`}
                      className="border-border bg-background/60 rounded-lg border p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-foreground text-xs font-medium">
                            {review.title || 'Customer review'}
                          </p>
                          <p className="text-muted-foreground mt-0.5 text-[10px]">
                            {[review.author, review.source, review.date]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        {review.rating != null && (
                          <span className="flex shrink-0 items-center gap-1 text-[10px] text-amber-400">
                            {review.rating.toFixed(0)}
                            <Star className="h-3 w-3 fill-current" aria-hidden />
                          </span>
                        )}
                      </div>
                      {review.text && (
                        <p className="text-muted-foreground mt-2 text-xs leading-relaxed whitespace-pre-line">
                          {review.text}
                        </p>
                      )}
                      {review.images.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {review.images.map((image, imageIndex) => (
                            <img
                              key={`${image}-${imageIndex}`}
                              src={image}
                              alt="Review photo"
                              className="border-border h-14 w-14 rounded border object-cover"
                              loading="lazy"
                            />
                          ))}
                        </div>
                      )}
                      {review.link && (
                        <a
                          href={review.link}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="text-accent mt-2 inline-flex items-center gap-1 text-[10px] hover:underline"
                        >
                          Read full review
                          <ExternalLink className="h-3 w-3" aria-hidden />
                        </a>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

      {!loading && (
        <section className="space-y-2">
          <h4 className="text-foreground flex items-center gap-1.5 text-sm font-medium">
            <History className="text-muted-foreground h-4 w-4" />
            Price history
          </h4>

          {detail?.priceHistoryAvailable && detail.priceHistory.length > 0 ? (
            <>
              <PriceHistoryChart points={detail.priceHistory} currency={currency} />
              <div className="border-border max-h-44 overflow-y-auto rounded-lg border">
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground bg-surface/60 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-medium">Date</th>
                      <th className="px-3 py-2 font-medium">Seller</th>
                      <th className="px-3 py-2 text-right font-medium">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {detail.priceHistory.map((point, index) => (
                      <tr key={`${point.date}-${point.seller ?? ''}-${index}`}>
                        <td className="px-3 py-1.5">{shortDate(point.date)}</td>
                        <td className="text-muted-foreground px-3 py-1.5">{point.seller || '—'}</td>
                        <td className="px-3 py-1.5 text-right font-medium">
                          {money(point.price, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="border-border text-muted-foreground flex items-start gap-2 rounded-lg border border-dashed px-3 py-3 text-xs">
              <TrendingDown className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Google does not publish price history for this product. Current seller prices are
                listed above.
              </span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Stars({ rating }: { rating: number }) {
  const filled = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          className={cn(
            'h-3 w-3',
            index < filled ? 'fill-current text-amber-400' : 'text-muted-foreground/30'
          )}
          aria-hidden
        />
      ))}
    </span>
  );
}

function RatingsBreakdown({ ratings }: { ratings: ProductDetail['ratings'] }) {
  const total = ratings.reduce((sum, rating) => sum + rating.count, 0);
  if (ratings.length === 0 || total === 0) return null;

  return (
    <div className="space-y-1" aria-label="Rating breakdown">
      {ratings.map(({ stars, count }) => (
        <div key={stars} className="flex items-center gap-1.5 text-[10px]">
          <span className="text-muted-foreground w-2 text-right tabular-nums">{stars}</span>
          <Star className="h-2.5 w-2.5 fill-current text-amber-400" aria-hidden />
          <div className="bg-background h-1.5 min-w-0 flex-1 overflow-hidden rounded-full">
            <div
              className="h-full rounded-full bg-amber-400/80"
              style={{ width: `${Math.round((count / total) * 100)}%` }}
            />
          </div>
          <span className="text-muted-foreground w-9 text-right tabular-nums">
            {count.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

function PriceHistoryChart({
  points,
  currency,
}: {
  points: ProductPricePoint[];
  currency: string;
}) {
  const width = 640;
  const height = 150;
  const padding = 12;

  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const prices = sorted.map((point) => point.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;

  const coordinates = sorted.map((point, index) => ({
    x: padding + (index / Math.max(sorted.length - 1, 1)) * (width - padding * 2),
    y: height - padding - ((point.price - min) / span) * (height - padding * 2),
  }));

  const line = coordinates.map((point) => `${point.x},${point.y}`).join(' ');
  const area = `${padding},${height - padding} ${line} ${width - padding},${height - padding}`;

  return (
    <div className="border-border bg-surface/30 rounded-lg border p-3">
      <div className="text-muted-foreground mb-1 flex items-center justify-between text-[10px]">
        <span>{shortDate(sorted[0].date)}</span>
        <span>
          {money(min, currency)} – {money(max, currency)}
        </span>
        <span>{shortDate(sorted[sorted.length - 1].date)}</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Price history chart"
        className="h-36 w-full"
        preserveAspectRatio="none"
      >
        <polygon points={area} className="fill-accent/10" />
        <polyline
          points={line}
          fill="none"
          className="stroke-accent"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
