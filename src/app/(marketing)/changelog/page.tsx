import type { Metadata } from 'next';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Changelog — ${siteConfig.name}`,
  description: 'See what\u2019s new in DerList — releases, improvements, and fixes.',
};

const releases = [
  {
    version: '0.15.0',
    date: 'November 2026',
    badge: 'In development',
    badgeVariant: 'accent' as const,
    changes: [
      {
        type: 'feature',
        text: 'Read-only public wishlist pages at /{username}/{wishlist} with canonical URLs',
      },
      {
        type: 'feature',
        text: 'Per-product public pages scoped to their wishlist — no global item browsing',
      },
      {
        type: 'feature',
        text: 'Account invitations with a read-only shared view and owner-managed revocation',
      },
      {
        type: 'feature',
        text: 'Settings → Product images: automatic background removal through a self-hosted rembg service',
      },
      {
        type: 'feature',
        text: 'Primary-image-only mode discards gallery extras while keeping the main image intact',
      },
      {
        type: 'feature',
        text: 'Dark-only minimal redesign with neutral surfaces, sans headings, and a single appearance',
      },
      {
        type: 'improvement',
        text: 'Responsive top navigation and rebuilt marketing pages across the app',
      },
      {
        type: 'improvement',
        text: 'Image preferences apply to fast import, manual products, and product editor saves',
      },
      {
        type: 'improvement',
        text: 'Public wishlist and product headers now use the new wordmark and monospaced labels',
      },
      {
        type: 'fix',
        text: 'Private, archived, and missing public lists and items now return real 404 responses',
      },
    ],
  },
  {
    version: '0.14.1',
    date: 'November 2026',
    badge: 'Open Beta',
    badgeVariant: 'default' as const,
    changes: [
      { type: 'feature', text: 'Published multi-platform container images on GHCR' },
      { type: 'feature', text: 'Automated E2E, security, CodeQL and Docker quality gates' },
      { type: 'feature', text: 'Immutable release tags and verified image digests' },
      {
        type: 'improvement',
        text: 'Dependency audit is clean after the nodemailer security upgrade',
      },
      { type: 'improvement', text: 'Published-image Compose example with backup and restore docs' },
    ],
  },
  {
    version: '0.14.0',
    date: 'November 2026',
    badge: 'Open Beta',
    badgeVariant: 'default' as const,
    changes: [
      { type: 'feature', text: 'Public registration with a username or an email address' },
      { type: 'feature', text: 'First-time GitHub and Google registration' },
      { type: 'feature', text: 'Sign in with either your email address or your username' },
      { type: 'feature', text: 'Password recovery and email verification when SMTP is configured' },
      { type: 'feature', text: 'Account identity card with username and verification status' },
      { type: 'improvement', text: 'OAuth-only accounts can set a password later' },
      { type: 'improvement', text: 'Case-insensitive, normalised email and username uniqueness' },
      { type: 'improvement', text: 'Rate limits on registration, sign-in and password recovery' },
      { type: 'improvement', text: 'First-run dashboard onboarding without sample data' },
    ],
  },
  {
    version: '0.1.0-beta',
    date: 'July 2026',
    badge: 'Previous',
    badgeVariant: 'secondary' as const,
    changes: [
      { type: 'feature', text: 'Premium UI redesign with glass effects and animations' },
      { type: 'feature', text: 'GitHub & Google OAuth authentication' },
      { type: 'feature', text: 'Command palette (Ctrl+K) with global search' },
      { type: 'feature', text: 'Toast notification system' },
      { type: 'feature', text: 'User settings: profile, password, connected accounts' },
      { type: 'feature', text: 'Docker production deployment with Caddy' },
      { type: 'feature', text: 'GitHub Actions CI/CD pipeline' },
      { type: 'improvement', text: 'Closed Beta branding across all pages' },
      { type: 'fix', text: 'Wishlist deletion confirm dialog crash' },
      { type: 'fix', text: 'Authenticated users now redirect to dashboard from homepage' },
    ],
  },
  {
    version: '0.0.5-alpha',
    date: 'July 2026',
    badge: 'Previous',
    badgeVariant: 'secondary' as const,
    changes: [
      { type: 'feature', text: 'Background job queue with scheduler and worker' },
      { type: 'feature', text: 'Price history tracking with change detection' },
      { type: 'feature', text: 'Product fetch jobs with exponential backoff' },
      { type: 'feature', text: 'Admin products page with sync/refresh controls' },
      { type: 'feature', text: 'Product detail page with price stats' },
    ],
  },
  {
    version: '0.0.4-alpha',
    date: 'July 2026',
    badgeVariant: 'secondary' as const,
    changes: [
      { type: 'feature', text: 'Smart product import from any URL' },
      { type: 'feature', text: 'Metadata extraction: JSON-LD, OpenGraph, Twitter Cards' },
      { type: 'feature', text: 'URL normalization and tracking param removal' },
      { type: 'feature', text: 'Duplicate product detection via canonical URL' },
      { type: 'feature', text: 'Import preview with confirmation step' },
    ],
  },
  {
    version: '0.0.3-alpha',
    date: 'July 2026',
    badgeVariant: 'secondary' as const,
    changes: [
      { type: 'feature', text: 'Universal wishlists with full CRUD' },
      { type: 'feature', text: 'Wishlist items with priority, quantity, purchase status' },
      {
        type: 'feature',
        text: 'Public wishlist sharing via /u/[username]/wishlist/[slug] (removed in v0.12.0)',
      },
      { type: 'feature', text: 'User dashboard with stats and recent activity' },
    ],
  },
  {
    version: '0.0.2-alpha',
    date: 'July 2026',
    badgeVariant: 'secondary' as const,
    changes: [
      { type: 'feature', text: 'Complete admin panel (users, invitations, waitlist, audit)' },
      { type: 'feature', text: 'Audit log with search and filters' },
      { type: 'feature', text: 'User management with role system' },
      { type: 'feature', text: 'Bulk waitlist operations' },
    ],
  },
  {
    version: '0.0.1-alpha',
    date: 'July 2026',
    badgeVariant: 'secondary' as const,
    changes: [
      { type: 'feature', text: 'Database-backed session authentication' },
      { type: 'feature', text: 'Invite-only registration system' },
      { type: 'feature', text: 'Argon2id password hashing' },
      { type: 'feature', text: 'Coming Soon landing page' },
    ],
  },
];

const typeColors: Record<string, string> = {
  feature: 'text-accent',
  improvement: 'text-success',
  fix: 'text-warning',
};

const typeLabels: Record<string, string> = {
  feature: 'New',
  improvement: 'Improved',
  fix: 'Fixed',
};

export default function ChangelogPage() {
  return (
    <div className="flex flex-col">
      <section className="border-border border-b py-18 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Changelog
            </Badge>
            <h1 className="text-foreground text-4xl font-bold tracking-tight sm:text-5xl">
              What&apos;s new in DerList.
            </h1>
            <p className="text-muted-foreground mt-4 text-lg">
              Every release, improvement, and fix — including the current 0.15.0 work on public
              lists, sharing, product capture and the dark redesign.
            </p>
          </AnimatedSection>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="before:bg-border relative flex flex-col gap-10 pl-6 before:absolute before:top-2 before:left-0 before:h-[calc(100%-1rem)] before:w-px">
            {releases.map((release, i) => (
              <AnimatedSection key={release.version} variant="fade-up" delay={i * 60}>
                <div className="relative">
                  <span className="bg-accent ring-background absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4" />
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-foreground text-base font-semibold">{release.version}</h2>
                    <span className="text-muted-foreground text-xs">{release.date}</span>
                    {release.badge && (
                      <Badge variant={release.badgeVariant} className="text-[10px]">
                        {release.badge}
                      </Badge>
                    )}
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {release.changes.map((change, j) => (
                      <li key={j} className="text-muted-foreground flex items-start gap-2 text-sm">
                        <span
                          className={`mt-0.5 shrink-0 text-[10px] font-semibold uppercase ${typeColors[change.type]}`}
                        >
                          {typeLabels[change.type]}
                        </span>
                        {change.text}
                      </li>
                    ))}
                  </ul>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
