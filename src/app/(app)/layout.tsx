import type { ReactNode } from 'react';
import { requireUser } from '@/lib/auth';
import { BottomTabBar } from '@/components/layout/BottomTabBar';
import { AppNav } from './AppNav';

interface AppLayoutProps {
  children: ReactNode;
}

/**
 * App layout — the collector's desk.
 *
 * Top bar carries the account; the bottom tab bar carries navigation and
 * floats over content on every breakpoint.
 */
export default async function AppLayout({ children }: AppLayoutProps) {
  const user = await requireUser();

  return (
    <div className="bg-background flex min-h-svh flex-col">
      <AppNav user={user} />
      <main className="mx-auto flex w-full max-w-[2200px] flex-1 flex-col px-4 pt-8 pb-28 sm:px-6 lg:px-8 lg:pt-10 2xl:px-10">
        {children}
      </main>
      <BottomTabBar variant="app" />
    </div>
  );
}
