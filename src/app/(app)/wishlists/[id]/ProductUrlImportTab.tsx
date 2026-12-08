'use client';

/**
 * Product URL — deterministic page import.
 *
 * The server reads the page with the existing retailer importers and returns
 * one draft. The user reviews it in ProductEditor before anything is saved.
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertCircle, ArrowLeft, Link2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ProductEditor } from '@/components/product';
import type { ProductEditorDraft } from '@/components/product/ProductEditor';

interface UrlResponse {
  success: boolean;
  draft?: ProductEditorDraft;
  error?: string;
}

export function ProductUrlImportTab({
  wishlistId,
  wishlistTitle,
}: {
  wishlistId: string;
  wishlistTitle: string;
}) {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [draft, setDraft] = useState<ProductEditorDraft | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setError('Enter a product URL that starts with http:// or https://.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setDraft(null);

    try {
      const response = await fetch('/api/products/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await response.json().catch(() => null)) as UrlResponse | null;

      if (!response.ok || !data?.success || !data.draft) {
        setError(data?.error || 'Could not read this product page. Try again.');
        return;
      }

      setDraft(data.draft);
    } catch {
      setError('Could not reach the importer. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (draft) {
    return (
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-foreground text-sm font-medium">Review imported product</h3>
            <p className="text-muted-foreground mt-0.5 text-xs">
              Read from the product page. Confirm the details before adding it to {wishlistTitle}.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
        </div>

        <ProductEditor
          draft={draft}
          wishlistId={wishlistId}
          mode="create"
          onSave={() => {
            setDraft(null);
            setUrl('');
            router.refresh();
          }}
          onCancel={() => setDraft(null)}
        />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label htmlFor="product-url" className="text-foreground text-sm font-medium">
        Product URL
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="product-url"
          type="url"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            if (error) setError(null);
          }}
          placeholder="https://www.amazon.com/dp/…"
          autoComplete="off"
          className="min-w-0 flex-1"
          disabled={isLoading}
        />
        <Button
          type="submit"
          disabled={isLoading || url.trim().length < 8}
          className="shrink-0 gap-2"
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          {isLoading ? 'Reading…' : 'Import URL'}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        Amazon, Best Buy, Newegg, PCPartPicker and most product pages are supported. The page is
        read directly from the product page.
      </p>

      {error && (
        <div className="border-danger/30 bg-danger/5 rounded-lg border p-3">
          <div className="text-danger flex items-start gap-2 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}
    </form>
  );
}
