import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Check, Clock, Rocket, Sparkles } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Roadmap — ${siteConfig.name}`,
  description:
    'What DerList has shipped and what comes next — public lists and sharing, the editorial redesign, product image controls, price alerts, comparison, and more.',
};

const recentlyShipped = [
  {
    date: 'Nov 30, 2026',
    title: 'Public lists & sharing',
    description:
      'Publish any collection as a read-only page at /{username}/{wishlist}, or invite another DerList account from the Share screen. Owners can revoke access at any time.',
  },
  {
    date: 'Nov 30, 2026',
    title: 'Scoped product pages',
    description:
      'Every visible product on a public list has its own page under that list. Private, archived, and unknown lists or items return a real 404 — there is no global item browse.',
  },
  {
    date: 'Nov 30, 2026',
    title: 'The editorial redesign',
    description:
      'A warmer paper-and-ink identity with Instrument Serif display type, a light default theme, rebuilt marketing pages, and responsive top navigation across the app.',
  },
  {
    date: 'Nov 30, 2026',
    title: 'Product image controls',
    description:
      'Remove a product background automatically with a self-hosted rembg service, or keep only the primary image and discard every gallery extra on import and save.',
  },
];

const phases = [
  {
    status: 'Released',
    icon: Check,
    color: 'border-success/35 bg-success/[0.04]',
    dot: 'bg-success',
    iconColor: 'text-success',
    items: [
      'Custom database-backed authentication',
      'GitHub & Google OAuth',
      'Public registration and username-or-email sign-in',
      'Private collections (CRUD, archive, categories, bulk actions)',
      'Smart product import (JSON-LD, OpenGraph, meta)',
      'AI assistant and provider routing',
      'Price history data model (worker available)',
      'Background job queue and scheduler',
      'Admin panel and audit logging',
      'Docker deployment and multi-platform GHCR images',
      'CI/CD and automated quality gates',
    ],
  },
  {
    status: 'In Progress',
    icon: Rocket,
    color: 'border-accent/40 bg-accent/[0.04]',
    dot: 'bg-accent',
    iconColor: 'text-accent',
    items: [
      'Next tagged release and migration notes',
      'Import reliability, duplicate detection, and re-identification',
      'Accessibility and mobile polish',
      'Background-removal deployment guidance',
      'More end-to-end coverage for public lists',
      'Open Beta launch hardening',
    ],
  },
  {
    status: 'Coming Soon',
    icon: Clock,
    color: 'border-warning/40 bg-warning/[0.04]',
    dot: 'bg-warning',
    iconColor: 'text-warning',
    items: [
      'Price drop alerts and notifications',
      'Price refresh with a configured provider',
      'CSV/JSON import and restore',
      'Browser extension',
      'Product comparison',
      'Advanced search and saved filters',
      'More retailer-specific adapters',
    ],
  },
  {
    status: 'Future',
    icon: Sparkles,
    color: 'border-border bg-surface',
    dot: 'bg-muted-foreground',
    iconColor: 'text-muted-foreground',
    items: [
      'Native desktop apps (Windows, macOS, Linux)',
      'Android and iOS apps',
      'Public API',
      'Offline mode',
      'Multi-language support',
      'Product research workspace',
    ],
  },
];

export default function RoadmapPage() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="border-border border-b py-20 sm:py-28">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Roadmap
            </Badge>
            <h1 className="text-foreground text-5xl leading-[0.98] tracking-[-0.02em] text-balance sm:text-6xl">
              What&apos;s done. What&apos;s next.
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-lg">
              DerList is built in public, one focused phase at a time. Here is the work that has
              landed and the work still ahead.
            </p>
            <p className="text-muted-foreground mt-6 font-mono text-[10px] tracking-[0.14em] uppercase">
              Last updated November 30, 2026
            </p>
          </AnimatedSection>
        </div>
      </section>

      {/* Recently completed */}
      <section className="border-border bg-surface/40 border-b py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <AnimatedSection variant="fade-up">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
                  Recently completed
                </p>
                <h2 className="text-foreground mt-2 text-3xl">The latest work.</h2>
              </div>
              <p className="text-muted-foreground font-mono text-[10px] tracking-[0.12em] uppercase">
                Merged to main
              </p>
            </div>
          </AnimatedSection>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {recentlyShipped.map((item, i) => (
              <AnimatedSection key={item.title} variant="fade-up" delay={i * 70}>
                <article className="border-border bg-card flex h-full flex-col rounded-lg border p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground font-mono text-[10px] tracking-[0.14em] uppercase">
                      {String(i + 1).padStart(2, '0')} / {item.date}
                    </span>
                    <Badge variant="success">Completed</Badge>
                  </div>
                  <h3 className="text-foreground mt-5 text-xl">{item.title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                    {item.description}
                  </p>
                </article>
              </AnimatedSection>
            ))}
          </div>

          <p className="text-muted-foreground mt-5 text-xs leading-relaxed">
            These changes are merged to main and queued for the next tagged release. Read the{' '}
            <Link href="/changelog" className="text-accent font-medium hover:underline">
              full changelog <ArrowUpRight className="inline h-3 w-3" aria-hidden />
            </Link>
            .
          </p>
        </div>
      </section>

      {/* Phases */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="flex flex-col gap-8">
            {phases.map((phase, i) => (
              <AnimatedSection key={phase.status} variant="fade-up" delay={i * 100}>
                <div className={`rounded-lg border p-6 sm:p-8 ${phase.color}`}>
                  <div className="mb-5 flex items-center gap-3">
                    <span
                      className={`bg-card ring-border flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${phase.iconColor}`}
                    >
                      <phase.icon className="h-4 w-4" />
                    </span>
                    <h2 className="text-foreground text-xl">{phase.status}</h2>
                    <Badge variant="outline" className="text-[10px]">
                      {phase.items.length} items
                    </Badge>
                  </div>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {phase.items.map((item) => (
                      <li
                        key={item}
                        className="text-muted-foreground flex items-start gap-2 text-sm"
                      >
                        <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${phase.dot}`} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </AnimatedSection>
            ))}
          </div>

          <AnimatedSection variant="fade-up">
            <div className="border-border bg-surface mt-12 flex flex-col gap-4 rounded-lg border p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div>
                <p className="text-muted-foreground font-mono text-[10px] tracking-[0.14em] uppercase">
                  The long version
                </p>
                <p className="text-foreground mt-1 text-sm">
                  Every feature area, including the honest gaps, lives in the project roadmap.
                </p>
              </div>
              <Link
                href="/changelog"
                className="text-accent inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:underline"
              >
                Browse the changelog <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          </AnimatedSection>
        </div>
      </section>
    </div>
  );
}
