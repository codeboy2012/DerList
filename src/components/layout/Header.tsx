import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Logo } from '@/components/ui/Logo';

/**
 * Header — a compact midnight masthead for the public site.
 *
 * Top-level navigation lives in the floating bottom tab bar (as on iOS); the
 * header only carries the brand and the account actions.
 */
export function Header() {
  return (
    <header className="border-border bg-background/95 sticky top-0 z-50 w-full border-b backdrop-blur-sm">
      <Container className="flex h-16 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            className="focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none"
            aria-label="DerList home"
          >
            <Logo size="sm" />
          </Link>
          <span className="border-border text-muted-foreground hidden items-center gap-1.5 border-l pl-4 text-[11px] font-medium lg:inline-flex">
            <span className="bg-success h-1.5 w-1.5 rounded-full" aria-hidden />
            Open beta
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          <Button asChild variant="outline" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/register">Start a list</Link>
          </Button>
        </div>
      </Container>
    </header>
  );
}
