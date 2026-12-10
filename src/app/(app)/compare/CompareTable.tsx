import Link from 'next/link';
import { Package } from 'lucide-react';
import type { ComparisonItem, ComparisonRow } from '@/lib/compare';
import { toSafeImageSrc } from '@/lib/security/url';

interface CompareTableProps {
  items: ComparisonItem[];
  rows: ComparisonRow[];
}

/**
 * Side-by-side product table.
 *
 * The row labels stay in the first column and stick to the left edge when the
 * table scrolls on a phone. Values wrap instead of being cut off, so long
 * specification text stays readable.
 */
export function CompareTable({ items, rows }: CompareTableProps) {
  const detailRows = rows.filter((row) => row.group === 'details');
  const specRows = rows.filter((row) => row.group === 'specs');

  return (
    <div className="overflow-x-auto">
      <table className="bg-card w-full min-w-[680px] border-collapse text-left">
        <caption className="sr-only">Side-by-side comparison of {items.length} products</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="bg-card border-border sticky left-0 z-20 w-36 min-w-36 border-b p-3 align-bottom"
            >
              <span className="text-muted-foreground font-mono text-[10px] tracking-[0.14em] uppercase">
                Product
              </span>
            </th>
            {items.map((item) => (
              <th
                key={item.id}
                scope="col"
                className="border-border min-w-[190px] border-b p-3 align-top font-normal"
              >
                <div className="flex flex-col gap-2.5">
                  <CompareImage image={item.image} title={item.title} />
                  {item.productId ? (
                    <Link
                      href={`/products/${item.productId}`}
                      className="text-foreground hover:text-accent focus-visible:ring-ring line-clamp-2 rounded-sm text-sm leading-snug font-semibold transition-colors hover:underline focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    <span className="text-foreground line-clamp-2 text-sm leading-snug font-semibold">
                      {item.title}
                    </span>
                  )}
                  <span className="text-muted-foreground inline-flex items-center gap-1 text-[11px]">
                    <span aria-hidden>{item.collectionIcon || '📋'}</span>
                    <span className="truncate">{item.collectionTitle}</span>
                  </span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {detailRows.map((row) => (
            <CompareRow key={row.key} row={row} />
          ))}

          {specRows.length > 0 && (
            <>
              <tr>
                <th
                  scope="colgroup"
                  colSpan={items.length + 1}
                  className="border-border bg-surface/60 text-muted-foreground border-y px-3 py-2 text-left font-mono text-[10px] tracking-[0.14em] uppercase"
                >
                  Specifications
                </th>
              </tr>
              {specRows.map((row) => (
                <CompareRow key={row.key} row={row} />
              ))}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CompareRow({ row }: { row: ComparisonRow }) {
  return (
    <tr data-differs={row.differs ? 'true' : undefined}>
      <th
        scope="row"
        className="bg-card border-border/60 sticky left-0 z-10 border-b p-3 align-top text-xs font-medium"
      >
        <span className="flex items-start gap-1.5">
          {row.differs && (
            <span className="bg-accent mt-1.5 h-1 w-1 shrink-0 rounded-full" aria-hidden />
          )}
          <span className="text-muted-foreground">{row.label}</span>
          {row.differs && <span className="sr-only">(values differ)</span>}
        </span>
      </th>
      {row.values.map((cell, index) => (
        <td
          key={index}
          className={`border-border/60 border-b p-3 align-top text-xs leading-relaxed ${
            row.differs ? 'bg-accent/[0.035]' : ''
          } ${row.key === 'price' ? 'text-foreground text-sm font-semibold tabular-nums' : 'text-foreground/90'}`}
        >
          {cell.href ? (
            <a
              href={cell.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent inline-flex hover:underline"
            >
              {cell.text}
            </a>
          ) : (
            <span className="break-words whitespace-pre-line">{cell.text}</span>
          )}
        </td>
      ))}
    </tr>
  );
}

function CompareImage({ image, title }: { image: string | null; title: string }) {
  const src = toSafeImageSrc(image);

  return (
    <span className="border-border flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border bg-white/[0.04]">
      {src ? (
        <img src={src} alt="" className="h-full w-full object-contain p-1.5" loading="lazy" />
      ) : (
        <Package
          className="text-muted-foreground/30 h-7 w-7"
          aria-label={`${title} has no image`}
        />
      )}
    </span>
  );
}
