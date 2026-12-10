import type { ReactNode } from 'react';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { BottomTabBar } from '@/components/layout/BottomTabBar';
import { AppNav } from './AppNav';

interface AppLayoutProps {
  children: ReactNode;
}

/**
 * App layout — the collector's desk.
 *
 * Top bar carries the account and, from lg up, the primary navigation. On
 * phones the floating bottom tab bar stays the only navigation, so the frame
 * reserves room for it there and drops that padding on desktop.
 */
export default async function AppLayout({ children }: AppLayoutProps) {
  const user = await requireUser();
  const unreadNotifications = await prisma.notification.count({
    where: { userId: user.id, readAt: null },
  });

  return (
    <div className="bg-background flex min-h-svh flex-col">
      <AppNav user={user} unreadNotifications={unreadNotifications} />
      <main className="animate-page-enter mx-auto flex w-full max-w-[1680px] flex-1 flex-col px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12 2xl:px-10">
        {children}
      </main>
      <BottomTabBar variant="app" />
    </div>
  );
}
