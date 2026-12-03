'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bot, Image, Key, LayoutDashboard, List, Palette, Settings, User } from 'lucide-react';
import { cn } from '@/utils/cn';

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const groups: NavGroup[] = [
  {
    label: 'Account',
    items: [
      { href: '/settings/profile', label: 'Profile', icon: User },
      { href: '/settings/account', label: 'Account', icon: Key },
    ],
  },
  {
    label: 'Preferences',
    items: [
      { href: '/settings/appearance', label: 'Appearance', icon: Palette },
      { href: '/settings/collections', label: 'Collections', icon: List },
      { href: '/settings/images', label: 'Product images', icon: Image },
    ],
  },
  {
    label: 'Connections',
    items: [
      { href: '/settings/providers', label: 'API Providers', icon: Settings },
      { href: '/settings/ai', label: 'AI Settings', icon: Bot },
    ],
  },
];

const linkBase =
  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none';

function linkClass(active: boolean) {
  return cn(
    linkBase,
    active
      ? 'bg-accent/10 text-accent'
      : 'text-muted-foreground hover:bg-surface hover:text-foreground'
  );
}

/**
 * Settings navigation.
 *
 * Routes are grouped by what the reader is trying to change rather than by the
 * order the pages were built. On narrow screens the group labels are hidden and
 * the links wrap into rows; on desktop they become a labelled sidebar.
 */
export function SettingsNav() {
  const pathname = usePathname();
  const overviewActive = pathname === '/settings';

  return (
    <nav aria-label="Settings" className="flex min-w-0 flex-col gap-4">
      <Link
        href="/settings"
        className={linkClass(overviewActive)}
        aria-current={overviewActive ? 'page' : undefined}
      >
        <LayoutDashboard className="h-4 w-4" aria-hidden />
        Overview
      </Link>

      {groups.map((group) => (
        <div
          key={group.label}
          role="group"
          aria-label={group.label}
          className="flex min-w-0 flex-col gap-1"
        >
          <p className="text-muted-foreground hidden px-3 font-mono text-[10px] tracking-[0.16em] uppercase lg:block">
            {group.label}
          </p>
          <div className="flex flex-wrap gap-1 lg:flex-col">
            {group.items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={linkClass(active)}
                  aria-current={active ? 'page' : undefined}
                >
                  <item.icon className="h-4 w-4" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
