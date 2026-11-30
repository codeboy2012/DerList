import type { ReactNode } from 'react';
import { requireUser } from '@/lib/auth';
import { AppNav } from './AppNav';

interface AppLayoutProps {
  children: ReactNode;
}

/**
 * App layout — the collector's desk.
 *
 * Top navigation spans the page; content is constrained to a readable column.
 */
export default async function AppLayout({ children }: AppLayoutProps) {
  const user = await requireUser();

  return (
    <div className="bg-background flex min-h-svh flex-col">
      <AppNav user={user} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {children}
      </main>
    </div>
  );
}
