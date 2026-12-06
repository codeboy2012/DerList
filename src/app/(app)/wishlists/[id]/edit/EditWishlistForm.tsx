'use client';

import { useActionState, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import type { ActionState } from '../../../../(auth)/actions';
import { updateWishlistAction } from '../../actions';

const initialState: ActionState = { success: false };

interface EditWishlistFormProps {
  wishlist: {
    id: string;
    title: string;
    description: string | null;
    visibility: string;
    icon: string | null;
    color: string | null;
    archived: boolean;
    publicUrl: string;
  };
}

export function EditWishlistForm({ wishlist }: EditWishlistFormProps) {
  const [state, formAction, pending] = useActionState(updateWishlistAction, initialState);
  const [visibility, setVisibility] = useState(wishlist.visibility);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="wishlistId" value={wishlist.id} />
      <input type="hidden" name="archived" value={String(wishlist.archived)} />

      {state.success && (
        <div className="border-success/30 bg-success/5 text-success flex items-center gap-2 rounded-lg border px-4 py-3 text-sm">
          <CheckCircle2 className="h-4 w-4" />
          Wishlist updated successfully.
        </div>
      )}

      {state.error && (
        <div
          role="alert"
          className="border-danger/30 bg-danger/5 text-danger rounded-lg border px-4 py-3 text-sm"
        >
          {state.error}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="edit-title" className="text-foreground text-sm font-medium">
          Title
        </label>
        <Input id="edit-title" name="title" required defaultValue={wishlist.title} />
        {state.fieldErrors?.title && (
          <p className="text-danger text-xs">{state.fieldErrors.title[0]}</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="edit-desc" className="text-foreground text-sm font-medium">
          Description
        </label>
        <Textarea
          id="edit-desc"
          name="description"
          defaultValue={wishlist.description ?? ''}
          rows={3}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="edit-visibility" className="text-foreground text-sm font-medium">
          Visibility
        </label>
        <Select
          id="edit-visibility"
          name="visibility"
          defaultValue={wishlist.visibility}
          onChange={(event) => setVisibility(event.target.value)}
        >
          <option value="PRIVATE">Private — only you can see it</option>
          <option value="PUBLIC">Public — anyone with the link can view it</option>
        </Select>
        <p className="text-muted-foreground text-xs">
          Visitors do not need a DerList account to view a public list. They can request access from
          the list page to keep it in their Shared tab.
        </p>
        {visibility === 'PUBLIC' && (
          <p className="text-muted-foreground text-xs">
            Public link:{' '}
            <a
              href={wishlist.publicUrl}
              target="_blank"
              rel="noreferrer"
              className="text-accent break-all underline"
            >
              {wishlist.publicUrl}
            </a>
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="edit-icon" className="text-foreground text-sm font-medium">
          Icon
        </label>
        <Input id="edit-icon" name="icon" defaultValue={wishlist.icon ?? ''} maxLength={10} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="edit-color" className="text-foreground text-sm font-medium">
          Color
        </label>
        <Input
          id="edit-color"
          name="color"
          defaultValue={wishlist.color ?? ''}
          placeholder="#c74a1b"
          className="max-w-40"
        />
      </div>

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} className="gap-2">
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {pending ? 'Saving...' : 'Save Changes'}
        </Button>
        <Button asChild variant="ghost">
          <a href={`/wishlists/${wishlist.id}`}>Cancel</a>
        </Button>
      </div>
    </form>
  );
}
