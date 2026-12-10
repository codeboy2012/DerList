'use client';

import { useActionState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import type { ActionState } from '../../(auth)/actions';
import { updatePurchaseDetailsAction } from './actions';

const initialState: ActionState = { success: false };

export interface PurchaseFormItem {
  id: string;
  title: string;
  purchasePrice: string | null;
  purchaseRetailer: string | null;
  purchasedAt: string | null;
  returnBy: string | null;
  warrantyUntil: string | null;
}

interface PurchaseDetailsFormProps {
  open: boolean;
  onClose: () => void;
  item: PurchaseFormItem;
  onSaved: () => void;
}

function dateInput(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}

/** Modal form for the real-world details of one purchased item. */
export function PurchaseDetailsForm({ open, onClose, item, onSaved }: PurchaseDetailsFormProps) {
  const [state, formAction, pending] = useActionState(updatePurchaseDetailsAction, initialState);

  useEffect(() => {
    if (state.success) onSaved();
    // React to every completed action, including a second save of the same
    // item. `onSaved` is intentionally omitted so a parent re-render cannot
    // close the dialog again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <Modal open={open} onClose={onClose} title="Edit purchase" size="md">
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="itemId" value={item.id} />

        <p className="text-muted-foreground -mt-1 text-sm">{item.title}</p>

        {state.error && (
          <div
            role="alert"
            className="border-danger/30 bg-danger/5 text-danger rounded-lg border px-3 py-2 text-xs"
          >
            {state.error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price paid" htmlFor="purchase-price">
            <Input
              id="purchase-price"
              name="purchasePrice"
              type="number"
              step="0.01"
              min="0"
              defaultValue={item.purchasePrice ?? ''}
              placeholder="—"
            />
          </Field>
          <Field label="Shop" htmlFor="purchase-retailer">
            <Input
              id="purchase-retailer"
              name="purchaseRetailer"
              maxLength={120}
              defaultValue={item.purchaseRetailer ?? ''}
              placeholder="e.g. Amazon"
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Purchased on" htmlFor="purchased-at">
            <Input
              id="purchased-at"
              name="purchasedAt"
              type="date"
              defaultValue={dateInput(item.purchasedAt)}
            />
          </Field>
          <Field label="Return by" htmlFor="return-by">
            <Input
              id="return-by"
              name="returnBy"
              type="date"
              defaultValue={dateInput(item.returnBy)}
            />
          </Field>
        </div>

        <Field label="Warranty until" htmlFor="warranty-until">
          <Input
            id="warranty-until"
            name="warrantyUntil"
            type="date"
            defaultValue={dateInput(item.warrantyUntil)}
          />
        </Field>

        <div className="border-border flex flex-wrap items-center gap-2 border-t pt-4">
          <Button type="submit" size="sm" disabled={pending} className="gap-2">
            {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {pending ? 'Saving…' : 'Save purchase'}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-foreground text-xs font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}
