'use client';

import { ExternalLink, FolderOpen } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { ItemRow } from './ItemRow';

interface CategoryItem {
  id: string;
  productId: string | null;
  title: string;
  description: string | null;
  url: string | null;
  image: string | null;
  brand: string | null;
  model: string | null;
  condition: string | null;
  availability: string | null;
  retailer: string | null;
  currentPrice: string | null;
  targetPrice: string | null;
  originalPrice: string | null;
  dealInfo: string | null;
  currency: string;
  priority: string;
  starPriority: number;
  quantity: number;
  purchased: boolean;
  notes: string | null;
  category: string | null;
}

interface CategoryMeta {
  name: string;
  description?: string | null;
  externalLink?: string | null;
  externalLinkLabel?: string | null;
  icon?: string | null;
  notes?: string | null;
}

/**
 * Sum a category when all priced items share one currency. A mixed category
 * gets a label instead of a false total.
 */
function categoryTotalLabel(items: CategoryItem[]): string | null {
  const priced = items.filter((item) => item.currentPrice != null);
  if (priced.length === 0) return null;
  const currencies = new Set(priced.map((item) => item.currency));
  if (currencies.size > 1) return 'Mixed currencies';
  const total = priced.reduce((sum, item) => sum + Number(item.currentPrice), 0);
  return `${formatPrice(total, { currency: [...currencies][0] })} total`;
}

interface CategoryViewProps {
  collections?: Array<{ id: string; title: string }>;
  items: CategoryItem[];
  wishlistId: string;
  categoryMeta?: CategoryMeta[];
  /** Bulk selection state, forwarded to each row. */
  selectedIds?: string[];
  onSelectChange?: (itemId: string, selected: boolean) => void;
}

/**
 * Groups wishlist items by category and renders each group with a section header,
 * total price, optional external link, and items sorted by star priority.
 */
export function CategoryView({
  items,
  wishlistId,
  categoryMeta = [],
  collections,
  selectedIds = [],
  onSelectChange,
}: CategoryViewProps) {
  // Group items by category
  const groups = new Map<string, CategoryItem[]>();
  const uncategorized: CategoryItem[] = [];

  for (const item of items) {
    const cat = item.category?.trim();
    if (cat) {
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(item);
    } else {
      uncategorized.push(item);
    }
  }

  // Build ordered category list — use categoryMeta order if available, then alphabetical for rest
  const metaOrder = categoryMeta.map((m) => m.name);
  const allCategoryNames = [...groups.keys()];
  const orderedNames = [
    ...metaOrder.filter((name) => groups.has(name)),
    ...allCategoryNames.filter((name) => !metaOrder.includes(name)).sort(),
  ];

  // Build metadata lookup
  const metaLookup = new Map(categoryMeta.map((m) => [m.name, m]));

  return (
    <div className="flex flex-col gap-6">
      {orderedNames.map((categoryName) => {
        const categoryItems = groups.get(categoryName)!;
        const meta = metaLookup.get(categoryName);
        const sortedItems = [...categoryItems].sort((a, b) => b.starPriority - a.starPriority);

        return (
          <CategorySection
            key={categoryName}
            name={categoryName}
            meta={meta}
            items={sortedItems}
            total={categoryTotalLabel(sortedItems)}
            wishlistId={wishlistId}
            collections={collections}
            selectedIds={selectedIds}
            onSelectChange={onSelectChange}
          />
        );
      })}

      {/* Uncategorized items */}
      {uncategorized.length > 0 && (
        <CategorySection
          name="Other"
          items={uncategorized.sort((a, b) => b.starPriority - a.starPriority)}
          total={categoryTotalLabel(uncategorized)}
          wishlistId={wishlistId}
          collections={collections}
          selectedIds={selectedIds}
          onSelectChange={onSelectChange}
        />
      )}
    </div>
  );
}

function CategorySection({
  name,
  meta,
  items,
  total,
  wishlistId,
  collections,
  selectedIds = [],
  onSelectChange,
}: {
  name: string;
  meta?: CategoryMeta;
  items: CategoryItem[];
  total: string | null;
  wishlistId: string;
  collections?: Array<{ id: string; title: string }>;
  selectedIds?: string[];
  onSelectChange?: (itemId: string, selected: boolean) => void;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      {/* Category header */}
      <div className="border-border flex items-center gap-2.5 border-b pb-2">
        <span className="bg-surface flex h-7 w-7 items-center justify-center rounded-lg text-sm">
          {meta?.icon || <FolderOpen className="text-muted-foreground h-3.5 w-3.5" />}
        </span>
        <div className="flex flex-1 items-baseline gap-3">
          <h3 className="text-foreground text-sm font-semibold">{name}</h3>
          {total && <span className="text-muted-foreground text-[11px] tabular-nums">{total}</span>}
          <span className="text-muted-foreground text-[10px]">
            {items.length} item{items.length !== 1 ? 's' : ''}
          </span>
        </div>
        {meta?.externalLink && (
          <a
            href={meta.externalLink}
            target="_blank"
            rel="noopener noreferrer"
            className="border-border bg-surface text-accent hover:bg-card hover:text-accent inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors"
          >
            <ExternalLink className="h-3 w-3" aria-hidden />
            {meta.externalLinkLabel || 'View Build'}
          </a>
        )}
      </div>

      {/* Category description */}
      {meta?.description && <p className="text-muted-foreground text-xs">{meta.description}</p>}

      {/* Items */}
      <div className="grid gap-2 2xl:grid-cols-2">
        {items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            wishlistId={wishlistId}
            collections={collections}
            selectable
            selected={selectedIds.includes(item.id)}
            onSelectChange={(checked) => onSelectChange?.(item.id, checked)}
          />
        ))}
      </div>

      {/* Category notes (expandable) */}
      {meta?.notes && (
        <details className="group mt-1">
          <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-[11px] font-medium transition-colors">
            Category notes...
          </summary>
          <div className="border-border/50 bg-surface/50 text-muted-foreground mt-2 rounded-lg border p-3 text-xs leading-relaxed">
            {meta.notes}
          </div>
        </details>
      )}
    </section>
  );
}
