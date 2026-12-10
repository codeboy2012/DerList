'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CopyCheck, Loader2, Merge } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { toSafeImageSrc } from '@/lib/security/url';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface DuplicateItem {
  id: string;
  title: string;
  image: string | null;
  currentPrice: string | null;
  currency: string;
  url: string | null;
}

interface DuplicateGroup {
  reason: 'url' | 'title';
  items: DuplicateItem[];
}

/**
 * Finds likely duplicates in one collection and merges them after the user
 * picks which copy to keep. Nothing is merged automatically.
 */
export function DuplicateManager({ wishlistId }: { wishlistId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState<DuplicateGroup[]>([]);
  const [targets, setTargets] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [merging, setMerging] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/wishlists/${wishlistId}/duplicates`, {
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => null)) as {
        groups?: DuplicateGroup[];
        error?: string;
      } | null;

      if (!response.ok) {
        setError(payload?.error ?? 'Could not check for duplicates.');
        return;
      }

      const nextGroups = payload?.groups ?? [];
      setGroups(nextGroups);
      setTargets(
        Object.fromEntries(nextGroups.map((group, index) => [index, group.items[0]?.id ?? '']))
      );
    } catch {
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }

  function openDialog() {
    setOpen(true);
    void load();
  }

  async function merge(groupIndex: number) {
    const group = groups[groupIndex];
    const targetId = targets[groupIndex];
    if (!group || !targetId) return;

    const source = group.items.find((item) => item.id !== targetId);
    if (!source) return;

    setMerging(groupIndex);
    setError(null);

    try {
      const response = await fetch(`/api/wishlists/items/${targetId}/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: source.id }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        setError(payload?.error ?? 'Could not merge these products.');
        return;
      }

      router.refresh();
      await load();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setMerging(null);
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={openDialog} className="gap-1.5">
        <CopyCheck className="h-3.5 w-3.5" aria-hidden />
        Duplicates
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Possible duplicates"
        description="DerList compares cleaned links and product names. Choose the copy to keep."
        size="lg"
        footer={
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Close
          </Button>
        }
      >
        {loading ? (
          <div className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Checking this collection…
          </div>
        ) : error ? (
          <div className="flex flex-col gap-3">
            <p role="alert" className="text-danger text-xs">
              {error}
            </p>
            <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : groups.length === 0 ? (
          <div className="py-8 text-center">
            <CopyCheck className="text-muted-foreground/30 mx-auto h-8 w-8" aria-hidden />
            <p className="text-foreground mt-2 text-sm font-medium">No duplicates found</p>
            <p className="text-muted-foreground mt-1 text-xs">
              Every product in this collection looks unique.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {groups.map((group, index) => (
              <section
                key={`${group.items[0]?.id}-${index}`}
                className="border-border bg-surface/40 rounded-lg border p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-foreground text-xs font-medium">{group.items.length} copies</p>
                  <span className="text-muted-foreground text-[10px]">
                    Matched by {group.reason === 'url' ? 'link' : 'name'}
                  </span>
                </div>

                <fieldset className="mt-2 flex flex-col gap-1.5">
                  <legend className="sr-only">Choose the copy to keep</legend>
                  {group.items.map((item) => {
                    const image = toSafeImageSrc(item.image);
                    return (
                      <label
                        key={item.id}
                        className="hover:bg-surface flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5"
                      >
                        <input
                          type="radio"
                          name={`target-${index}`}
                          value={item.id}
                          checked={targets[index] === item.id}
                          onChange={() =>
                            setTargets((current) => ({ ...current, [index]: item.id }))
                          }
                          className="accent-accent h-3.5 w-3.5 shrink-0"
                        />
                        <span className="bg-surface flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded">
                          {image ? (
                            <img
                              src={image}
                              alt=""
                              className="h-full w-full object-contain"
                              loading="lazy"
                            />
                          ) : (
                            <CopyCheck className="text-muted/30 h-4 w-4" aria-hidden />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-foreground block truncate text-xs font-medium">
                            {item.title}
                          </span>
                          <span className="text-muted-foreground block truncate text-[10px]">
                            {item.currentPrice != null
                              ? formatPrice(Number(item.currentPrice), { currency: item.currency })
                              : 'No price'}
                            {item.url ? ` · ${item.url}` : ''}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>

                <div className="mt-2 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="gap-1.5"
                    disabled={merging === index}
                    onClick={() => void merge(index)}
                  >
                    {merging === index ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Merge className="h-3.5 w-3.5" aria-hidden />
                    )}
                    Keep selected and merge
                  </Button>
                </div>
              </section>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}
