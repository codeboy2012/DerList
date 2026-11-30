'use client';

import { useActionState } from 'react';
import { CheckCircle2, Loader2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { inviteToWishlistAction } from './actions';
import type { InviteState } from './types';

const initialState: InviteState = { status: 'idle' };

export function InviteForm({ wishlistId, disabled }: { wishlistId: string; disabled?: boolean }) {
  const [state, formAction, pending] = useActionState(inviteToWishlistAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="wishlistId" value={wishlistId} />

      <label htmlFor="invite-identifier" className="text-foreground text-sm font-medium">
        Username or email
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="invite-identifier"
          name="identifier"
          placeholder="alex or alex@example.com"
          autoComplete="off"
          required
          disabled={disabled}
          aria-invalid={Boolean(state.fieldErrors?.identifier) || undefined}
        />
        <Button type="submit" disabled={pending || disabled} className="shrink-0 gap-2">
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <UserPlus className="h-4 w-4" aria-hidden />
          )}
          {pending ? 'Inviting...' : 'Send invite'}
        </Button>
      </div>

      {state.fieldErrors?.identifier && (
        <p className="text-danger text-xs">{state.fieldErrors.identifier[0]}</p>
      )}
      <p className="text-muted-foreground text-xs">
        They need an existing DerList account. Invitations appear in their Shared tab.
      </p>

      {state.status === 'success' && state.message && (
        <p
          role="status"
          className="border-success/30 bg-success/5 text-success flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      )}
      {state.status === 'error' && state.message && (
        <p
          role="alert"
          className="border-danger/30 bg-danger/5 text-danger rounded-lg border px-3 py-2 text-xs"
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
