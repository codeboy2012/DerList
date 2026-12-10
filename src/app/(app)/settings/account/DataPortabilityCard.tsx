'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Download, FileUp, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { GlassPanel } from '@/components/ui/GlassPanel';

interface ImportSummary {
  createdCollections: number;
  createdItems: number;
  skipped: number;
  errors: string[];
}

/**
 * Export and restore controls.
 *
 * Export downloads a complete copy. Import is additive: it creates new
 * collections and items and never replaces or removes existing data.
 */
export function DataPortabilityCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = fileRef.current?.files?.[0];

    if (!file) {
      setError('Choose a CSV or JSON file first.');
      setSummary(null);
      return;
    }

    setPending(true);
    setError(null);
    setSummary(null);

    try {
      const body = new FormData();
      body.set('file', file);

      const response = await fetch('/api/account/import', {
        method: 'POST',
        body,
      });
      const data = (await response.json().catch(() => null)) as
        (ImportSummary & { error?: string }) | null;

      if (!response.ok) {
        setError(data?.error ?? 'Import failed.');
        return;
      }

      if (!data) {
        setError('The server returned an unreadable result.');
        return;
      }

      setSummary({
        createdCollections: Number(data.createdCollections) || 0,
        createdItems: Number(data.createdItems) || 0,
        skipped: Number(data.skipped) || 0,
        errors: Array.isArray(data.errors) ? data.errors.slice(0, 20) : [],
      });
      form.reset();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <GlassPanel>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileUp className="text-accent h-4 w-4" aria-hidden />
          Export and restore
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground text-sm">
            Download every collection, product and note. JSON keeps the full record, including
            specs. CSV opens in a spreadsheet.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href="/api/account/export" prefetch={false} download>
                <Download className="h-3.5 w-3.5" aria-hidden />
                Download JSON
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href="/api/account/export/csv" prefetch={false} download>
                <Download className="h-3.5 w-3.5" aria-hidden />
                Download CSV
              </Link>
            </Button>
          </div>
        </div>

        <div className="border-warning/25 bg-warning/[0.03] rounded-lg border p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="text-warning mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div className="flex flex-col gap-1">
              <p className="text-foreground text-sm font-medium">Restore from a file</p>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Import only adds data. It never deletes or replaces your lists. Restored collections
                start private.
              </p>
            </div>
          </div>

          <form onSubmit={handleImport} className="mt-3 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="data-import-file" className="text-foreground text-xs font-medium">
                CSV or DerList JSON (max 5 MB)
              </label>
              <input
                ref={fileRef}
                id="data-import-file"
                name="file"
                type="file"
                accept=".csv,.json,text/csv,application/json"
                className="border-border bg-surface text-foreground file:bg-card file:text-foreground hover:file:border-border-hover w-full cursor-pointer rounded-md border text-xs file:mr-3 file:cursor-pointer file:border-0 file:border-r file:px-3 file:py-2 file:text-xs file:font-medium"
              />
            </div>

            {error && (
              <p role="alert" className="text-danger text-xs">
                {error}
              </p>
            )}

            {summary && (
              <div
                role="status"
                aria-live="polite"
                className="border-success/25 bg-success/[0.04] rounded-md border px-3 py-2 text-xs"
              >
                <p className="text-foreground font-medium">
                  Added {summary.createdCollections}{' '}
                  {summary.createdCollections === 1 ? 'collection' : 'collections'} and{' '}
                  {summary.createdItems} {summary.createdItems === 1 ? 'item' : 'items'}.
                </p>
                {summary.skipped > 0 && (
                  <p className="text-muted-foreground mt-1">
                    Skipped {summary.skipped} {summary.skipped === 1 ? 'row' : 'rows'}.
                  </p>
                )}
                {summary.errors.length > 0 && (
                  <details className="mt-2">
                    <summary className="text-muted-foreground cursor-pointer">
                      Show {summary.errors.length}{' '}
                      {summary.errors.length === 1 ? 'warning' : 'warnings'}
                    </summary>
                    <ul className="text-muted-foreground mt-1 list-disc space-y-1 pl-4">
                      {summary.errors.map((message, index) => (
                        <li key={`${index}-${message}`}>{message}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}

            <div>
              <Button type="submit" size="sm" disabled={pending} className="gap-2">
                {pending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <FileUp className="h-3.5 w-3.5" aria-hidden />
                )}
                {pending ? 'Importing…' : 'Import file'}
              </Button>
            </div>
          </form>
        </div>
      </CardContent>
    </GlassPanel>
  );
}
