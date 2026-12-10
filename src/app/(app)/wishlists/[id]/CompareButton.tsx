'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Package, Scale } from 'lucide-react';
import { MAX_COMPARE_ITEMS } from '@/lib/compare';
import { formatPrice } from '@/lib/format';
import { toSafeImageSrc } from '@/lib/security/url';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Modal } from '@/components/ui/Modal';

export interface CompareItemOption {
  id: string;
  title: string;
  image: string | null;
  currentPrice: string | null;
  currency: string;
}

interface CompareButtonProps {
  items: CompareItemOption[];
}

/**
 * Collection-header action that opens a small product picker.
 *
 * The selection is temporary and local: nothing is saved until the user opens
 * the comparison page.
 */
export function CompareButton({ items }: CompareButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (id: string, checked: boolean) => {
    setSelected((current) => {
      if (!checked) return current.filter((value) => value !== id);
      if (current.includes(id) || current.length >= MAX_COMPARE_ITEMS) return current;
      return [...current, id];
    });
  };

  const go = () => {
    if (selected.length < 2) return;
    setOpen(false);
    router.push(`/compare?ids=${selected.join(',')}`);
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => setOpen(true)}
        disabled={items.length < 2}
        title={items.length < 2 ? 'Add at least two products to compare them' : undefined}
      >
        <Scale className="h-3.5 w-3.5" aria-hidden />
        Compare
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Compare products"
        description="Choose two to four products from this collection."
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <span className="text-muted-foreground text-xs" aria-live="polite">
              {selected.length} of {MAX_COMPARE_ITEMS} selected
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={go}
                disabled={selected.length < 2}
                className="gap-1.5"
              >
                <Scale className="h-3.5 w-3.5" aria-hidden />
                Compare {selected.length > 0 ? `${selected.length} products` : 'products'}
              </Button>
            </div>
          </div>
        }
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Products in this collection</legend>

          {items.map((item) => {
            const checked = selected.includes(item.id);
            const atLimit = !checked && selected.length >= MAX_COMPARE_ITEMS;
            const image = toSafeImageSrc(item.image);
            const amount = item.currentPrice != null ? Number(item.currentPrice) : null;
            const priceLabel =
              amount != null && Number.isFinite(amount)
                ? formatPrice(amount, { currency: item.currency })
                : null;

            return (
              <Checkbox
                key={item.id}
                id={`compare-item-${item.id}`}
                checked={checked}
                disabled={atLimit}
                onChange={(event) => toggle(item.id, event.target.checked)}
                className={`w-full items-center rounded-lg border p-3 transition-colors ${
                  checked
                    ? 'border-accent/40 bg-accent/[0.06]'
                    : 'border-border bg-surface/40 hover:border-border-hover'
                } ${atLimit ? 'opacity-60' : ''}`}
                label={
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="border-border flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white/[0.04]">
                      {image ? (
                        <img
                          src={image}
                          alt=""
                          className="h-full w-full object-contain p-1"
                          loading="lazy"
                        />
                      ) : (
                        <Package className="text-muted-foreground/30 h-5 w-5" aria-hidden />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-foreground line-clamp-2 text-xs leading-snug font-medium">
                        {item.title}
                      </span>
                      <span className="text-muted-foreground text-[11px] leading-none font-normal">
                        {priceLabel ?? 'No price yet'}
                      </span>
                    </span>
                  </span>
                }
              />
            );
          })}
        </fieldset>

        <p className="text-muted-foreground mt-3 text-[11px] leading-relaxed">
          You can compare up to {MAX_COMPARE_ITEMS} products at once. Untick a product to pick a
          different one.
        </p>
      </Modal>
    </>
  );
}
