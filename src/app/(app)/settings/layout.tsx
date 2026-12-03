import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { SettingsNav } from './SettingsNav';

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="derlist-glass-scope mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-8">
      <div className="flex items-center gap-3 lg:col-span-2">
        <Link
          href="/dashboard"
          className="text-muted-foreground hover:bg-surface hover:text-foreground flex h-8 w-8 items-center justify-center rounded-md transition-colors"
          aria-label="Back to dashboard"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-foreground text-3xl leading-none">Settings</h1>
      </div>

      <SettingsNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
