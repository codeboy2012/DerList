import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowUpRight,
  BellRing,
  Image,
  Key,
  List,
  Palette,
  Settings,
  User,
  Webhook,
} from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';

export const metadata: Metadata = {
  title: `Settings — ${siteConfig.name}`,
};

const accountSettings = [
  {
    href: '/settings/profile',
    title: 'Profile',
    description: 'Your display name, username, email and profile picture.',
    icon: User,
  },
  {
    href: '/settings/account',
    title: 'Account & security',
    description: 'Password, email verification and account deletion.',
    icon: Key,
  },
];

const preferenceSettings = [
  {
    href: '/settings/appearance',
    title: 'Appearance',
    description: 'Accent colour, seasonal theme, motion, glass and screen privacy.',
    icon: Palette,
  },
  {
    href: '/settings/collections',
    title: 'Collections',
    description: 'The sort order, purchase filter and layout new collection views start with.',
    icon: List,
  },
  {
    href: '/settings/images',
    title: 'Product images',
    description: 'Background removal and primary-image-only preferences for imports.',
    icon: Image,
  },
  {
    href: '/settings/alerts',
    title: 'Price & stock alerts',
    description: 'The products that notify you about a price target or a return to stock.',
    icon: BellRing,
  },
];

const connectionSettings = [
  {
    href: '/settings/providers',
    title: 'API Providers',
    description: 'SerpAPI product data, Brave web search and image services.',
    icon: Settings,
  },
  {
    href: '/settings/api',
    title: 'API & webhooks',
    description: 'Personal tokens for scripts, and signed events to another service.',
    icon: Webhook,
  },
];

export default async function SettingsOverviewPage() {
  const user = await requireUser();

  return (
    <div className="flex flex-col gap-8">
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span
              className="bg-accent/10 text-accent flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-base font-semibold uppercase"
              aria-hidden
            >
              {user.displayName.charAt(0)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-foreground text-sm font-semibold">{user.displayName}</p>
                <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                  {user.emailVerified ? 'Email verified' : 'Email unverified'}
                </Badge>
              </div>
              <p className="text-muted-foreground text-xs">@{user.username}</p>
              <p className="text-muted-foreground mt-1 text-xs break-all">{user.email}</p>
            </div>
          </div>
          <Button asChild variant="secondary" size="sm" className="w-fit shrink-0">
            <Link href="/settings/profile">Edit profile</Link>
          </Button>
        </CardContent>
      </Card>

      <SettingsSection
        title="Account"
        description="Who you are on this DerList instance."
        items={accountSettings}
      />
      <SettingsSection
        title="Preferences"
        description="Appearance, collection defaults and image handling."
        items={preferenceSettings}
      />
      <SettingsSection
        title="Connections"
        description="Optional services that power product lookup and imports."
        items={connectionSettings}
      />
    </div>
  );
}

function SettingsSection({
  title,
  description,
  items,
}: {
  title: string;
  description: string;
  items: Array<{
    href: string;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-foreground text-sm font-semibold">{title}</h2>
        <p className="text-muted-foreground mt-1 text-xs">{description}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group border-border bg-card hover:border-border-hover focus-visible:ring-ring flex min-w-0 items-start gap-3 rounded-lg border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="bg-surface text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="text-foreground text-sm font-medium">{item.title}</span>
                  <ArrowUpRight
                    className="text-muted-foreground group-hover:text-accent h-3.5 w-3.5 shrink-0 transition-colors"
                    aria-hidden
                  />
                </span>
                <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
                  {item.description}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
