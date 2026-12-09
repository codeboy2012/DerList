'use client';

import { Info, Link2, ShieldCheck, TriangleAlert } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { ProductMatchConfirmation } from '@/lib/products/lookup-types';

/**
 * Explain whether Google Shopping supplied the sellers in this draft.
 * A confirmed match is reassuring; a name-only or URL-only result tells the
 * user to review the offers before saving.
 */
export function ProductMatchNotice({
  match,
  compact = false,
  className,
}: {
  match: ProductMatchConfirmation;
  compact?: boolean;
  className?: string;
}) {
  const confirmed = match.confirmed;
  const urlOnly = match.method === 'url-only';
  const Icon = confirmed
    ? ShieldCheck
    : urlOnly
      ? Link2
      : match.method === 'name'
        ? Info
        : TriangleAlert;
  const title = confirmed
    ? 'Same product confirmed'
    : urlOnly
      ? 'Saved URL data only'
      : match.method === 'name'
        ? 'Matched by name'
        : 'Match not confirmed';

  return (
    <div
      role="status"
      className={cn(
        'flex gap-2.5 rounded-lg border px-3 py-2.5',
        confirmed
          ? 'border-success/25 bg-success/5'
          : urlOnly
            ? 'border-accent/25 bg-accent/5'
            : 'border-warning/30 bg-warning/5',
        className
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 h-4 w-4 shrink-0',
          confirmed ? 'text-success' : urlOnly ? 'text-accent-text' : 'text-warning'
        )}
        aria-hidden
      />
      <div className="min-w-0">
        <p
          className={cn(
            'text-xs font-semibold',
            confirmed ? 'text-success' : urlOnly ? 'text-accent-text' : 'text-warning'
          )}
        >
          {title}
        </p>
        <p
          className={cn(
            'text-muted-foreground text-xs leading-relaxed',
            compact ? 'mt-0.5 line-clamp-2' : 'mt-1'
          )}
        >
          {match.message}
        </p>
        {!confirmed && !urlOnly && match.candidateTitle && (
          <p className="text-muted-foreground mt-1 truncate text-[11px]">
            Found: {match.candidateTitle}
          </p>
        )}
      </div>
    </div>
  );
}
