'use client';

import { useActionState, useState } from 'react';
import { GlassButton } from '@zakisheriff/liquid-glass';
import { ArrowUpDown, CheckCircle2, Filter, Loader2, RotateCcw } from 'lucide-react';
import {
  COLLECTION_FILTER_OPTIONS,
  COLLECTION_SORT_OPTIONS,
  COLLECTION_VIEW_OPTIONS,
  DEFAULT_COLLECTION_DEFAULTS,
  isCollectionFilter,
  isCollectionSort,
  isCollectionView,
  type CollectionDefaults,
} from '@/lib/preferences/collection-defaults';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { Select } from '@/components/ui/Select';
import type { ActionState } from '../../../(auth)/actions';
import { resetCollectionDefaultsAction, saveCollectionDefaultsAction } from './actions';

const initialState: ActionState = { success: false };

interface CollectionDefaultsFormProps {
  initialDefaults: CollectionDefaults;
}

export function CollectionDefaultsForm({ initialDefaults }: CollectionDefaultsFormProps) {
  const [state, formAction, pending] = useActionState(saveCollectionDefaultsAction, initialState);
  const [values, setValues] = useState<CollectionDefaults>(initialDefaults);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-foreground text-base font-semibold">Collection defaults</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Choose how a collection starts when you open it without a sort, filter, or view in the
          URL. These defaults are stored in this browser, not on your account.
        </p>
      </div>

      <form action={formAction} className="flex flex-col gap-6">
        <GlassPanel>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <ArrowUpDown className="text-accent h-4 w-4" aria-hidden />
              Default sort order
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <label
              htmlFor="collection-default-sort"
              className="text-foreground text-sm font-medium"
            >
              Sort order
            </label>
            <Select
              id="collection-default-sort"
              name="sort"
              value={values.sort}
              onChange={(event) => {
                const sort = event.target.value;
                if (isCollectionSort(sort)) {
                  setValues((current) => ({ ...current, sort }));
                }
              }}
              disabled={pending}
            >
              {COLLECTION_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <p className="text-muted-foreground text-xs">
              Manual order keeps the arrangement you set by dragging items. You can always change
              the sort on an individual collection.
            </p>
          </CardContent>
        </GlassPanel>

        <GlassPanel>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Filter className="text-accent h-4 w-4" aria-hidden />
              Starting view
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="collection-default-filter"
                className="text-foreground text-sm font-medium"
              >
                Purchase filter
              </label>
              <Select
                id="collection-default-filter"
                name="filter"
                value={values.filter}
                onChange={(event) => {
                  const filter = event.target.value;
                  if (isCollectionFilter(filter)) {
                    setValues((current) => ({ ...current, filter }));
                  }
                }}
                disabled={pending}
              >
                {COLLECTION_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <p className="text-muted-foreground text-xs">
                The filter selected when a collection opens.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="collection-default-view"
                className="text-foreground text-sm font-medium"
              >
                Layout
              </label>
              <Select
                id="collection-default-view"
                name="view"
                value={values.view}
                onChange={(event) => {
                  const view = event.target.value;
                  if (isCollectionView(view)) {
                    setValues((current) => ({ ...current, view }));
                  }
                }}
                disabled={pending}
              >
                {COLLECTION_VIEW_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <p className="text-muted-foreground text-xs">
                Categories only appear automatically when a collection has categories.
              </p>
            </div>
          </CardContent>
        </GlassPanel>

        <div className="flex flex-wrap items-center gap-3">
          <GlassButton
            type="submit"
            variant="filled"
            tint="var(--accent)"
            size="sm"
            disabled={pending}
            icon={
              pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : undefined
            }
          >
            {pending ? 'Saving…' : 'Save collection defaults'}
          </GlassButton>
          {state.success && (
            <span className="text-success inline-flex items-center gap-1.5 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              Saved
            </span>
          )}
          {state.error && <span className="text-danger text-xs">{state.error}</span>}
        </div>
      </form>

      <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
        <form
          action={resetCollectionDefaultsAction}
          onSubmit={() => setValues({ ...DEFAULT_COLLECTION_DEFAULTS })}
        >
          <GlassButton
            type="submit"
            variant="clear"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden />}
          >
            Reset to DerList defaults
          </GlassButton>
        </form>
        <p className="text-muted-foreground text-xs">
          Resets to manual order, all items, and the category layout.
        </p>
      </div>
    </div>
  );
}
