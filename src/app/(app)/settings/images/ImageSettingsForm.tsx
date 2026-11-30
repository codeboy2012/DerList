'use client';

import { useActionState, useState } from 'react';
import { CheckCircle2, Image as ImageIcon, Loader2, Wand2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import type { ActionState } from '../../../(auth)/actions';
import { saveImageSettingsAction } from './actions';

const initialState: ActionState = { success: false };

interface ImageSettingsFormProps {
  initialSettings: {
    autoRemoveBackground: boolean;
    mainImageOnly: boolean;
  };
  removalConfigured: boolean;
}

export function ImageSettingsForm({ initialSettings, removalConfigured }: ImageSettingsFormProps) {
  const [state, formAction, pending] = useActionState(saveImageSettingsAction, initialState);
  const [autoRemoveBackground, setAutoRemoveBackground] = useState(
    initialSettings.autoRemoveBackground
  );
  const [mainImageOnly, setMainImageOnly] = useState(initialSettings.mainImageOnly);

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-6">
      <div>
        <h2 className="text-foreground text-base font-semibold">Product images</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Choose how DerList treats product images when you import or save a product. These
          preferences apply to every collection on your account.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Wand2 className="text-accent h-4 w-4" aria-hidden />
            Background removal
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ToggleRow
            label="Remove backgrounds automatically"
            hint="Send each product's primary image through the background-removal service before saving it."
            checked={autoRemoveBackground}
            onChange={setAutoRemoveBackground}
          />
          <input
            type="hidden"
            name="autoRemoveBackground"
            value={autoRemoveBackground ? 'true' : 'false'}
          />

          <div
            className={cn(
              'flex items-start gap-2 rounded-md border px-3 py-2.5 text-xs',
              removalConfigured
                ? 'border-success/30 bg-success/5 text-success'
                : 'border-border bg-surface text-muted-foreground'
            )}
          >
            <ImageIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <p>
              {removalConfigured
                ? 'Background removal service connected.'
                : 'No background-removal service is configured on this instance. Images are saved unchanged until IMAGE_REMOVAL_URL points at a rembg server.'}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <ImageIcon className="text-accent h-4 w-4" aria-hidden />
            Main image only
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ToggleRow
            label="Keep only the main product image"
            hint="Discard gallery and extra product images on save. The primary image is always kept intact."
            checked={mainImageOnly}
            onChange={setMainImageOnly}
          />
          <input type="hidden" name="mainImageOnly" value={mainImageOnly ? 'true' : 'false'} />
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending} className="gap-2">
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
          {pending ? 'Saving…' : 'Save image preferences'}
        </Button>
        {state.success && (
          <span className="text-success inline-flex items-center gap-1.5 text-xs">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            Saved
          </span>
        )}
        {state.error && <span className="text-danger text-xs">{state.error}</span>}
      </div>
    </form>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="hover:bg-surface/60 flex cursor-pointer items-center justify-between gap-4 rounded-md px-2 py-3 transition-colors">
      <span className="flex flex-col">
        <span className="text-foreground text-sm font-medium">{label}</span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full border transition-colors',
          checked ? 'border-accent bg-accent' : 'border-border bg-card'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          )}
        />
      </button>
    </label>
  );
}
