'use client';

import { useActionState, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { ActionState } from '../../actions';
import { acceptInvitationAction } from './actions';

const initialState: ActionState = { success: false };

interface InviteFormProps {
  token: string;
  email: string;
}

/**
 * InviteForm — Client Component for the invitation acceptance flow.
 * Pre-fills the token (hidden) and shows the invitee's email (read-only).
 */
export function InviteForm({ token, email }: InviteFormProps) {
  const [state, formAction, pending] = useActionState(acceptInvitationAction, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  return (
    <form
      action={formAction}
      className="border-border bg-card flex flex-col gap-5 rounded-lg border p-8"
      noValidate
    >
      {/* Hidden token */}
      <input type="hidden" name="token" value={token} />

      {/* Form-level error */}
      {state.error && (
        <div
          role="alert"
          className="border-danger/30 bg-danger/5 text-danger rounded-lg border px-4 py-3 text-sm"
        >
          {state.error}
        </div>
      )}

      {/* Email (read-only, pre-filled from invitation) */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="invite-email" className="text-foreground text-sm font-medium">
          Email
        </label>
        <Input
          id="invite-email"
          type="email"
          value={email}
          readOnly
          disabled
          className="opacity-70"
        />
        <p className="text-muted-foreground text-xs">
          This is the email your invitation was sent to.
        </p>
      </div>

      {/* Username */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="invite-username" className="text-foreground text-sm font-medium">
          Username
        </label>
        <Input
          id="invite-username"
          name="username"
          required
          placeholder="yourname"
          autoComplete="username"
          aria-invalid={!!state.fieldErrors?.username}
          aria-describedby={state.fieldErrors?.username ? 'invite-username-error' : undefined}
        />
        {state.fieldErrors?.username ? (
          <p id="invite-username-error" className="text-danger text-xs">
            {state.fieldErrors.username[0]}
          </p>
        ) : (
          <p className="text-muted-foreground text-xs">
            Lowercase letters, numbers, hyphens, underscores. 3–32 characters.
          </p>
        )}
      </div>

      {/* Display Name */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="invite-displayname" className="text-foreground text-sm font-medium">
          Display Name
        </label>
        <Input
          id="invite-displayname"
          name="displayName"
          required
          placeholder="Your Name"
          autoComplete="name"
          aria-invalid={!!state.fieldErrors?.displayName}
          aria-describedby={state.fieldErrors?.displayName ? 'invite-displayname-error' : undefined}
        />
        {state.fieldErrors?.displayName && (
          <p id="invite-displayname-error" className="text-danger text-xs">
            {state.fieldErrors.displayName[0]}
          </p>
        )}
      </div>

      {/* Password */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="invite-password" className="text-foreground text-sm font-medium">
          Password
        </label>
        <div className="relative">
          <Input
            id="invite-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="At least 8 characters"
            autoComplete="new-password"
            className="pr-10"
            aria-invalid={!!state.fieldErrors?.password}
            aria-describedby={state.fieldErrors?.password ? 'invite-password-error' : undefined}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-card absolute top-1/2 right-3 -translate-y-1/2 rounded-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden />
            ) : (
              <Eye className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
        {state.fieldErrors?.password && (
          <p id="invite-password-error" className="text-danger text-xs">
            {state.fieldErrors.password[0]}
          </p>
        )}
      </div>

      {/* Confirm Password */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="invite-confirm" className="text-foreground text-sm font-medium">
          Confirm Password
        </label>
        <div className="relative">
          <Input
            id="invite-confirm"
            name="confirmPassword"
            type={showConfirm ? 'text' : 'password'}
            required
            placeholder="Re-enter your password"
            autoComplete="new-password"
            className="pr-10"
            aria-invalid={!!state.fieldErrors?.confirmPassword}
            aria-describedby={
              state.fieldErrors?.confirmPassword ? 'invite-confirm-error' : undefined
            }
          />
          <button
            type="button"
            onClick={() => setShowConfirm((s) => !s)}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-card absolute top-1/2 right-3 -translate-y-1/2 rounded-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
          >
            {showConfirm ? (
              <EyeOff className="h-4 w-4" aria-hidden />
            ) : (
              <Eye className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
        {state.fieldErrors?.confirmPassword && (
          <p id="invite-confirm-error" className="text-danger text-xs">
            {state.fieldErrors.confirmPassword[0]}
          </p>
        )}
      </div>

      {/* Submit */}
      <Button
        type="submit"
        disabled={pending}
        className="bg-accent text-accent-foreground shadow-accent/20 hover:bg-accent/90 mt-1 w-full gap-2 shadow-lg disabled:opacity-60"
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {pending ? 'Creating account...' : 'Create Account'}
      </Button>
    </form>
  );
}
