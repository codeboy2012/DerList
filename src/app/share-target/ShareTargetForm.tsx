'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CheckCircle2, Link2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';

interface ShareTargetFormProps {
  collections: Array<{ id: string; title: string }>;
  initialUrl: string;
  initialTitle: string;
  sharedText: string;
}

interface SavedResult {
  itemTitle: string;
  wishlistId: string;
}

export function ShareTargetForm({
  collections,
  initialUrl,
  initialTitle,
  sharedText,
}: ShareTargetFormProps) {
  const [wishlistId, setWishlistId] = useState(collections[0]?.id ?? '');
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedResult | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!wishlistId) {
      setError('Choose a collection.');
      return;
    }
    if (!url.trim() && !title.trim()) {
      setError('Add a product link or a title.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/share-target', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wishlistId,
          url: url.trim(),
          title: title.trim(),
          text: sharedText,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        itemTitle?: string;
      } | null;

      if (!response.ok || !data?.success) {
        setError(data?.error ?? 'Could not save this product. Try again.');
        return;
      }

      setSaved({
        itemTitle: data.itemTitle || title.trim() || 'Product',
        wishlistId,
      });
    } catch {
      setError('Could not reach DerList. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="text-success h-4 w-4" aria-hidden />
            Saved to your list
          </CardTitle>
          <CardDescription aria-live="polite">
            &ldquo;{saved.itemTitle}&rdquo; is now in the collection.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href={`/wishlists/${saved.wishlistId}`}>Open collection</Link>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <Link href={`/wishlists/${saved.wishlistId}?add=true`}>Add another product</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Link2 className="text-accent h-4 w-4" aria-hidden />
          Product details
        </CardTitle>
        <CardDescription>
          DerList reads the product page when it can. If a shop blocks the request, the link and
          title are still saved for you to fill in later.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="border-danger/30 bg-danger/5 text-danger rounded-lg border px-3 py-2 text-xs"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="share-url" className="text-foreground text-xs font-medium">
              Product link
            </label>
            <Input
              id="share-url"
              type="url"
              inputMode="url"
              placeholder="https://shop.example.com/product"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
            <p className="text-muted-foreground text-[11px]">
              Only http and https links can be imported.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="share-title" className="text-foreground text-xs font-medium">
              Title <span className="text-muted-foreground font-normal">(optional)</span>
            </label>
            <Input
              id="share-title"
              value={title}
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="What is this product?"
            />
          </div>

          {sharedText && (
            <div className="border-border bg-surface rounded-lg border px-3 py-2">
              <p className="text-muted-foreground text-[10px] font-medium tracking-wider uppercase">
                Shared text
              </p>
              <p className="text-muted-foreground mt-1 line-clamp-4 text-xs break-words whitespace-pre-line">
                {sharedText}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="share-collection" className="text-foreground text-xs font-medium">
              Collection
            </label>
            <Select
              id="share-collection"
              value={wishlistId}
              onChange={(event) => setWishlistId(event.target.value)}
              required
            >
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.title}
                </option>
              ))}
            </Select>
          </div>

          <div className="border-border flex flex-wrap items-center gap-2 border-t pt-4">
            <Button type="submit" size="sm" disabled={saving} className="gap-2">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {saving ? 'Saving…' : 'Save product'}
            </Button>
            <p className="text-muted-foreground text-[11px]">
              The import runs once. Nothing is saved until you press the button.
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
