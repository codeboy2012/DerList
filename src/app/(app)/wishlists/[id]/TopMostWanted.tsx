import { Package, Trophy } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { WishlistPriorityDisplay } from '@/components/ui/WishlistPriority';

interface TopItem {
  id: string;
  title: string;
  currentPrice: string | null;
  originalPrice: string | null;
  currency: string;
  starPriority: number;
  dealInfo: string | null;
  notes: string | null;
  retailer: string | null;
  image: string | null;
  brand?: string | null;
}

interface TopPick {
  position: number;
  itemId: string;
}

interface TopMostWantedProps {
  items: TopItem[];
  /** User-curated picks. If provided and non-empty, these override auto-selection. */
  topPicks?: TopPick[];
}

/**
 * Displays the Top 3 Most Wanted items.
 * Uses curated Top Picks if set by the user, otherwise auto-selects
 * the three highest star-priority unpurchased items.
 */
export function TopMostWanted({ items, topPicks }: TopMostWantedProps) {
  const itemMap = new Map(items.map((item) => [item.id, item]));
  const curated = topPicks
    ? [...topPicks]
        .sort((a, b) => a.position - b.position)
        .map((pick) => itemMap.get(pick.itemId))
        .filter((item): item is TopItem => item !== undefined)
    : [];

  const isCurated = curated.length > 0;
  // Fallback: auto-select by priority then price when there are no valid
  // curated picks left.
  const top3 = isCurated
    ? curated
    : [...items]
        .sort((a, b) => {
          if (b.starPriority !== a.starPriority) return b.starPriority - a.starPriority;
          return (Number(b.currentPrice) || 0) - (Number(a.currentPrice) || 0);
        })
        .slice(0, 3);

  if (top3.length === 0) return null;

  const pricedItems = top3.filter((item) => item.currentPrice != null);
  const currencies = new Set(pricedItems.map((item) => item.currency));
  const combinedTotal = pricedItems.reduce(
    (sum, item) => sum + (Number(item.currentPrice) || 0),
    0
  );
  // Only show one combined amount when every pick uses the same currency.
  const combinedCurrency = currencies.size === 1 ? [...currencies][0] : null;
  const medals = ['🥇', '🥈', '🥉'];

  return (
    <section className="via-card to-card rounded-lg border border-yellow-500/20 bg-gradient-to-br from-yellow-500/5 p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-yellow-500/10">
          <Trophy className="h-4 w-4 text-yellow-400" />
        </span>
        <div>
          <h2 className="text-foreground text-sm font-semibold">
            {isCurated ? 'Top Picks' : 'Most Wanted'}
          </h2>
          {combinedTotal > 0 && combinedCurrency && (
            <span className="text-muted-foreground text-[11px]">
              Combined:{' '}
              <span className="text-foreground font-medium">
                {formatPrice(combinedTotal, { currency: combinedCurrency })}
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {top3.map((item, index) => (
          <div
            key={item.id}
            className="border-border/50 bg-background/50 hover:border-border flex items-center gap-3 rounded-md border px-4 py-3 transition-colors"
          >
            {/* Medal / Rank */}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-yellow-500/10 text-lg">
              {medals[index]}
            </span>

            {/* Image */}
            {item.image ? (
              <span className="bg-surface flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                <img
                  src={item.image}
                  alt=""
                  className="h-full w-full object-contain"
                  loading="lazy"
                />
              </span>
            ) : (
              <span className="bg-surface flex h-12 w-12 shrink-0 items-center justify-center rounded-lg">
                <Package className="text-muted-foreground/30 h-5 w-5" />
              </span>
            )}

            {/* Content */}
            <div className="flex flex-1 flex-col gap-0.5 overflow-hidden">
              <span className="text-foreground truncate text-sm font-medium">{item.title}</span>
              <div className="flex items-center gap-2">
                <WishlistPriorityDisplay value={item.starPriority} showLabel={false} />
                {item.brand && (
                  <span className="text-muted-foreground text-[10px]">{item.brand}</span>
                )}
                {item.retailer && (
                  <span className="text-muted-foreground text-[10px]">{item.retailer}</span>
                )}
                {item.dealInfo && (
                  <span className="rounded-full bg-green-500/10 px-1.5 py-0.5 text-[9px] font-medium text-green-400">
                    {item.dealInfo}
                  </span>
                )}
              </div>
            </div>

            {/* Price */}
            <div className="shrink-0 text-right">
              {item.currentPrice != null && (
                <span className="text-foreground text-sm font-bold tabular-nums">
                  {formatPrice(Number(item.currentPrice), { currency: item.currency })}
                </span>
              )}
              {item.originalPrice != null &&
                Number(item.originalPrice) > (Number(item.currentPrice) || 0) && (
                  <span className="text-muted-foreground block text-[10px] line-through">
                    {formatPrice(Number(item.originalPrice), { currency: item.currency })}
                  </span>
                )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
