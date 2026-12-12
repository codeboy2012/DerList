import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { isGitHubEnabled, isGoogleEnabled } from '@/lib/auth/oauth';
import { isEmailConfigured } from '@/lib/email';
import { siteConfig } from '@/lib/site-config';
import { LogoIcon } from '@/components/ui/Logo';
import { LoginForm } from './LoginForm';
import { OAuthButtons } from './OAuthButtons';

export const metadata: Metadata = {
  title: `Sign In — ${siteConfig.name}`,
  description: 'Sign in to your DerList account with your email, username, GitHub or Google.',
};

interface LoginPageProps {
  searchParams: Promise<{ error?: string; verified?: string; redirect?: string }>;
}

/** Same-site relative paths only. */
function safeRedirectPath(value: string | undefined): string {
  if (!value) return '/dashboard';
  const target = value.trim();
  if (
    !target.startsWith('/') ||
    target.startsWith('//') ||
    target.startsWith('/\\') ||
    target.length > 2048
  ) {
    return '/dashboard';
  }
  return target;
}

const OAUTH_ERRORS: Record<string, string> = {
  account_disabled: 'Your account has been disabled. Contact an administrator.',
  email_missing:
    'Your provider did not share an email address, so sign-in could not continue. Register with email and password instead.',
  email_unverified:
    'Your provider did not confirm a verified email address, so no account was created or linked. Verify the address with your provider, or register with email and password.',
  oauth_invalid_state: 'Authentication failed because the request expired. Please try again.',
  oauth_code_exchange_failed:
    'Authentication failed while contacting the provider. Please try again.',
  oauth_profile_failed: 'The provider profile could not be loaded. Please try again.',
  oauth_registration_failed: 'Your account could not be created. Please try again.',
  oauth_rate_limited: 'Too many accounts were created from this network. Please try again later.',
  oauth_already_linked_other: 'That provider account is already linked to a different user.',
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const redirectTo = safeRedirectPath(params.redirect);
  if (user) redirect(redirectTo);

  const oauthError = params.error ? OAUTH_ERRORS[params.error] : null;
  const githubEnabled = isGitHubEnabled();
  const googleEnabled = isGoogleEnabled();
  const hasOAuth = githubEnabled || googleEnabled;
  const passwordRecoveryEnabled = isEmailConfigured();

  return (
    <div className="border-border bg-background flex min-h-svh flex-col items-center justify-center border-b px-4 py-12">
      <div className="animate-fade-up w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Link href="/" className="mb-5" aria-label="DerList home">
            <LogoIcon size="lg" />
          </Link>
          <span className="border-accent/30 bg-accent/5 text-accent mb-3 inline-flex items-center gap-2 rounded-sm border px-3 py-1 font-mono text-[10px] font-medium tracking-[0.14em] uppercase">
            <span aria-hidden className="bg-accent h-1.5 w-1.5 rounded-full" />
            Open Beta
          </span>
          <h1 className="text-foreground text-4xl leading-none">Welcome back</h1>
          <p className="text-muted-foreground mt-1.5 text-sm">
            Sign in to your {siteConfig.name} account
          </p>
        </div>

        {params.verified === '1' && (
          <div
            role="status"
            className="border-success/30 bg-success/5 text-success mb-5 rounded-md border px-4 py-3 text-xs"
          >
            Your email address is verified. You can sign in now.
          </div>
        )}

        {oauthError && (
          <div
            role="alert"
            className="border-danger/20 bg-danger/5 text-danger mb-5 rounded-md border px-4 py-3 text-xs"
          >
            {oauthError}
          </div>
        )}

        {hasOAuth && (
          <>
            <OAuthButtons githubEnabled={githubEnabled} googleEnabled={googleEnabled} />
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="border-border w-full border-t" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-background text-muted-foreground px-3 text-xs">
                  or sign in with email or username
                </span>
              </div>
            </div>
          </>
        )}

        <LoginForm passwordRecoveryEnabled={passwordRecoveryEnabled} redirectTo={redirectTo} />

        <p className="text-muted-foreground mt-6 text-center text-sm">
          New to {siteConfig.name}?{' '}
          <Link
            href="/register"
            className="text-accent focus-visible:ring-ring rounded-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
          >
            Create a free account
          </Link>
        </p>
      </div>
    </div>
  );
}
