'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  List,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Logo } from '@/components/ui/Logo';
import { logoutAction } from '../(auth)/actions';

const mainNav = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/wishlists', label: 'Wishlists', icon: List },
  { href: '/assistant', label: 'Assistant', icon: MessageCircle },
  { href: '/settings/profile', label: 'Settings', icon: Settings },
] as const;

interface AppNavProps {
  user: { role: string; displayName: string; username: string };
}

/**
 * AppNav — the collection desk.
 *
 * A single horizontal masthead replaces the old fixed sidebar. Navigation is
 * always one row on desktop, and a paper panel on small screens.
 */
export function AppNav({ user }: AppNavProps) {
  const pathname = usePathname();
  const isAdmin = user.role === 'ADMIN' || user.role === 'OWNER';
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [mobileOpen]);

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    if (href.startsWith('/settings')) return pathname.startsWith('/settings');
    return pathname.startsWith(href);
  };

  return (
    <header className="border-border bg-background/95 sticky top-0 z-40 border-b backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-8">
          <Link href="/dashboard" aria-label="DerList dashboard">
            <Logo size="sm" />
          </Link>

          <nav aria-label="App navigation" className="hidden items-center gap-6 md:flex">
            {mainNav.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex items-center gap-1.5 border-b py-1 text-[13px] font-medium transition-colors',
                    active
                      ? 'border-accent text-foreground'
                      : 'text-muted-foreground hover:text-foreground border-transparent'
                  )}
                >
                  <item.icon className="h-3.5 w-3.5" aria-hidden />
                  {item.label}
                </Link>
              );
            })}

            {isAdmin && (
              <Link
                href="/admin"
                className={cn(
                  'inline-flex items-center gap-1.5 text-[13px] font-medium transition-colors',
                  pathname.startsWith('/admin')
                    ? 'text-accent'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-muted-foreground hidden font-mono text-[10px] tracking-[0.12em] uppercase sm:inline">
            @{user.username}
          </span>
          <span
            className="border-border bg-surface text-foreground flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-semibold uppercase"
            aria-hidden
          >
            {user.displayName.charAt(0)}
          </span>
          <form action={logoutAction} className="hidden md:block">
            <button
              type="submit"
              className="text-muted-foreground hover:border-border-hover hover:text-foreground inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              Sign out
            </button>
          </form>

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="text-foreground hover:bg-surface inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors md:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <div className="bg-background border-border animate-fade-down absolute inset-x-0 top-0 border-b shadow-xl">
            <div className="border-border flex h-16 items-center justify-between border-b px-4">
              <Logo size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="text-muted-foreground hover:text-foreground inline-flex h-9 w-9 items-center justify-center rounded-md"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav aria-label="Mobile navigation" className="flex flex-col px-4 py-2">
              {mainNav.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'border-border flex items-center gap-3 border-b py-3.5 text-sm font-medium',
                      active ? 'text-accent' : 'text-foreground'
                    )}
                  >
                    <item.icon className="h-4 w-4" aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
              {isAdmin && (
                <Link
                  href="/admin"
                  className="border-border text-foreground flex items-center gap-3 border-b py-3.5 text-sm font-medium"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                  Admin
                </Link>
              )}
            </nav>

            <div className="flex items-center justify-between gap-3 px-4 py-4">
              <span className="text-muted-foreground font-mono text-[10px] tracking-[0.1em] uppercase">
                Signed in as @{user.username}
              </span>
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden />
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
