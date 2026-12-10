'use client';

import { usePathname, useRouter } from 'next/navigation';
import { GlassNav } from '@zakisheriff/liquid-glass';
import {
  History,
  Home,
  Info,
  Layers,
  LayoutDashboard,
  List,
  Map,
  ReceiptText,
  Search,
  Settings,
} from 'lucide-react';
import { cn } from '@/utils/cn';

export interface NavTab {
  label: string;
  href: string;
  icon: React.ReactNode;
  /** Routes that keep this tab selected. */
  match: (pathname: string) => boolean;
}

type Tab = NavTab;

const iconClass = 'h-6 w-6';

/**
 * Public site tabs: the five top-level marketing destinations (Apple HIG keeps
 * tab bars to five or fewer).
 */
const marketingTabs: Tab[] = [
  { label: 'Home', href: '/', icon: <Home className={iconClass} />, match: (path) => path === '/' },
  {
    label: 'Features',
    href: '/features',
    icon: <Layers className={iconClass} />,
    match: (path) => path.startsWith('/features'),
  },
  {
    label: 'Roadmap',
    href: '/roadmap',
    icon: <Map className={iconClass} />,
    match: (path) => path.startsWith('/roadmap'),
  },
  {
    label: 'Changelog',
    href: '/changelog',
    icon: <History className={iconClass} />,
    match: (path) => path.startsWith('/changelog'),
  },
  {
    label: 'About',
    href: '/about',
    icon: <Info className={iconClass} />,
    match: (path) => path.startsWith('/about'),
  },
];

/** Signed-in tabs: the five top-level destinations of the app. */
export const APP_TABS: NavTab[] = [
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: <LayoutDashboard className={iconClass} />,
    match: (path) => path === '/dashboard',
  },
  {
    label: 'Wishlists',
    href: '/wishlists',
    icon: <List className={iconClass} />,
    match: (path) => path.startsWith('/wishlists'),
  },
  {
    label: 'Search',
    href: '/search',
    icon: <Search className={iconClass} />,
    match: (path) => path.startsWith('/search'),
  },
  {
    label: 'Purchases',
    href: '/purchases',
    icon: <ReceiptText className={iconClass} />,
    match: (path) => path.startsWith('/purchases'),
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: <Settings className={iconClass} />,
    match: (path) => path.startsWith('/settings'),
  },
];

interface BottomTabBarProps {
  variant: 'marketing' | 'app';
}

/**
 * BottomTabBar — the primary navigation, a floating Liquid Glass tab bar that
 * stays visible on every breakpoint.
 *
 * The bar is fixed above the safe area with a pointer-events pass-through
 * wrapper so content behind it can still be read and scrolled. Pages outside
 * the five tabs (Security, Contact, Status…) leave the bar unselected.
 */
export function BottomTabBar({ variant }: BottomTabBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const tabs = variant === 'app' ? APP_TABS : marketingTabs;
  const activeIndex = tabs.findIndex((tab) => tab.match(pathname));

  return (
    <div
      data-theme="dark"
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center',
        'px-3 pb-[calc(env(safe-area-inset-bottom)+14px)] sm:px-6',
        // Signed-in navigation moves into the masthead at desktop widths.
        variant === 'app' && 'lg:hidden'
      )}
    >
      <div
        className="derlist-tabbar pointer-events-auto w-full"
        data-active={activeIndex >= 0 ? 'true' : 'false'}
      >
        <GlassNav
          items={tabs.map(({ label, icon }) => ({ label, icon }))}
          activeIndex={activeIndex}
          onChange={(index) => {
            const tab = tabs[index];
            if (tab) router.push(tab.href);
          }}
          intensity={6}
          aria-label={variant === 'app' ? 'App sections' : 'Site sections'}
        />
      </div>
    </div>
  );
}
