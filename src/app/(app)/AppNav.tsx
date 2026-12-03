'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Logo } from '@/components/ui/Logo';
import { logoutAction } from '../(auth)/actions';

interface AppNavProps {
  user: { role: string; displayName: string; username: string; avatarUrl: string | null };
}

/**
 * AppNav — the application masthead.
 *
 * Navigation lives in the bottom tab bar; this bar carries identity, admin
 * access and sign out.
 */
export function AppNav({ user }: AppNavProps) {
  const pathname = usePathname();
  const isAdmin = user.role === 'ADMIN' || user.role === 'OWNER';

  return (
    <header className="border-border bg-background/95 sticky top-0 z-40 border-b backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-[2200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 2xl:px-10">
        <Link href="/dashboard" aria-label="DerList dashboard">
          <Logo size="sm" />
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-3">
          {isAdmin && (
            <Link
              href="/admin"
              aria-current={pathname.startsWith('/admin') ? 'page' : undefined}
              className="text-muted-foreground hover:border-border-hover hover:text-foreground inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium transition-colors"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          <span className="text-muted-foreground hidden font-mono text-[10px] tracking-[0.12em] uppercase md:inline">
            @{user.username}
          </span>
          <Avatar src={user.avatarUrl ?? undefined} name={user.displayName} size="sm" />

          <form action={logoutAction}>
            <button
              type="submit"
              className="text-muted-foreground hover:border-border-hover hover:text-foreground inline-flex h-8 items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
              <span className="sr-only sm:hidden">Sign out</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
