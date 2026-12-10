'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, ShieldCheck } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Avatar } from '@/components/ui/Avatar';
import { Logo } from '@/components/ui/Logo';
import { APP_TABS } from '@/components/layout/BottomTabBar';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { logoutAction } from '../(auth)/actions';

interface AppNavProps {
  user: { role: string; displayName: string; username: string; avatarUrl: string | null };
  unreadNotifications: number;
}

/**
 * AppNav — the application masthead.
 *
 * Carries identity and desktop navigation. On phones the primary navigation
 * stays in the floating bottom tab bar; from lg up it moves here as a labelled,
 * pointer-friendly row so desktop users are not reaching for a mobile control.
 */
export function AppNav({ user, unreadNotifications }: AppNavProps) {
  const pathname = usePathname();
  const isAdmin = user.role === 'ADMIN' || user.role === 'OWNER';

  return (
    <header className="border-border bg-background/95 sticky top-0 z-40 border-b backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-[1680px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-6 lg:px-8 2xl:px-10">
        <Link
          href="/dashboard"
          aria-label="DerList dashboard"
          className="focus-visible:ring-accent/40 shrink-0 rounded-md outline-none focus-visible:ring-2"
        >
          <Logo size="sm" />
        </Link>

        <nav aria-label="Primary" className="hidden min-w-0 flex-1 justify-center lg:flex">
          <div className="border-border/70 bg-surface/40 flex items-center gap-1 rounded-xl border p-1">
            {APP_TABS.map((tab) => {
              const active = tab.match(pathname);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'focus-visible:ring-accent/40 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2',
                    active
                      ? 'bg-accent/10 text-accent-text ring-accent/20 ring-1'
                      : 'text-muted-foreground hover:bg-surface hover:text-foreground'
                  )}
                >
                  <span className="[&>svg]:h-4 [&>svg]:w-4" aria-hidden>
                    {tab.icon}
                  </span>
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {isAdmin && (
            <Link
              href="/admin"
              aria-current={pathname.startsWith('/admin') ? 'page' : undefined}
              className="text-muted-foreground hover:border-border-hover hover:text-foreground focus-visible:ring-accent/40 inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          <NotificationBell initialUnreadCount={unreadNotifications} />

          <span className="text-muted-foreground hidden font-mono text-[10px] tracking-[0.12em] uppercase md:inline">
            @{user.username}
          </span>

          <Link
            href="/settings/profile"
            aria-label="Open your profile settings"
            className="focus-visible:ring-accent/40 rounded-full outline-none focus-visible:ring-2"
          >
            <Avatar src={user.avatarUrl ?? undefined} name={user.displayName} size="sm" />
          </Link>

          <form action={logoutAction}>
            <button
              type="submit"
              className="text-muted-foreground hover:border-border-hover hover:text-foreground focus-visible:ring-accent/40 inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden lg:inline">Sign out</span>
              <span className="sr-only lg:hidden">Sign out</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
