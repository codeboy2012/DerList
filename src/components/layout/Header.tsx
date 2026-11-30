'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Logo } from '@/components/ui/Logo';

const navItems = [
  { label: 'Features', href: '/features' },
  { label: 'Roadmap', href: '/roadmap' },
  { label: 'Changelog', href: '/changelog' },
  { label: 'Security', href: '/security' },
  { label: 'Open Source', href: '/open-source' },
  { label: 'About', href: '/about' },
] as const;

/**
 * Header — a printed masthead for the public site.
 *
 * Solid paper instead of floating glass, a hairline rule and mono metadata.
 */
export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <header className="border-border bg-background/95 sticky top-0 z-50 w-full border-b backdrop-blur-sm">
      <Container className="flex h-20 items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            className="focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none"
            aria-label="DerList home"
          >
            <Logo size="sm" />
          </Link>
          <span className="border-border text-muted-foreground hidden border-l pl-4 font-mono text-[10px] tracking-[0.18em] uppercase lg:inline">
            Est. 2025 · Vol. 01
          </span>
        </div>

        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-sm font-mono text-[11px] tracking-[0.08em] uppercase transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="text-foreground hover:text-accent hidden text-[13px] font-semibold sm:inline"
          >
            Sign in
          </Link>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/register">Start a list</Link>
          </Button>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="text-foreground hover:bg-surface focus-visible:ring-ring inline-flex h-10 w-10 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </Container>

      {mobileOpen && (
        <div className="border-border bg-background animate-fade-down absolute inset-x-0 top-full border-b lg:hidden">
          <Container className="flex flex-col py-2">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="border-border text-foreground hover:text-accent border-b py-3 text-sm font-medium transition-colors"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/contact"
              onClick={() => setMobileOpen(false)}
              className="border-border text-foreground hover:text-accent border-b py-3 text-sm font-medium transition-colors"
            >
              Contact
            </Link>
            <Link
              href="/status"
              onClick={() => setMobileOpen(false)}
              className="border-border text-foreground hover:text-accent border-b py-3 text-sm font-medium transition-colors"
            >
              Status
            </Link>
            <div className="flex flex-col gap-2 pt-4 pb-3">
              <Button asChild variant="outline" size="sm">
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  Sign In
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register" onClick={() => setMobileOpen(false)}>
                  Start a list
                </Link>
              </Button>
            </div>
          </Container>
        </div>
      )}
    </header>
  );
}
