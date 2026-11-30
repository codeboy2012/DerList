import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Globe2,
  Key,
  Link2,
  Plus,
  Search,
  Shield,
  Sparkles,
  TrendingDown,
  Zap,
} from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Features — ${siteConfig.name}`,
  description:
    'What DerList does — scrape product links, look up products, add items manually, keep private or public lists, and clean up product images.',
};

const features = [
  {
    icon: Link2,
    title: 'Smart Product Import',
    description:
      'Paste a product URL and scrape the title, images, price, brand, retailer, availability and specifications. No manual data entry for pages that expose standard metadata.',
    bullets: ['Paste any URL', 'JSON-LD & OpenGraph', 'Store-agnostic', 'Duplicate detection'],
  },
  {
    icon: Search,
    title: 'Product Lookup',
    description:
      'Search a connected shopping provider when you do not have a link. Review the match before saving it, with the source and product details kept beside the item.',
    bullets: ['Provider search', 'Match review', 'No invented fields', 'Works with manual entry'],
  },
  {
    icon: Plus,
    title: 'Manual Adding',
    description:
      'Add a product by hand when a page cannot be read or you already know the details. Type only what you know — DerList leaves the rest empty instead of guessing.',
    bullets: ['No URL required', 'Honest empty fields', 'Title, price & notes', 'Edit any time'],
  },
  {
    icon: Globe2,
    title: 'Private or Public Lists',
    description:
      'Every collection starts private. Publish one as a read-only page at your own URL, invite another account for a read-only shared view, or revoke access later.',
    bullets: [
      'Private by default',
      'Read-only public page',
      'Per-item product pages',
      'Owner-controlled sharing',
    ],
  },
  {
    icon: Sparkles,
    title: 'Product Image Controls',
    description:
      'Clean product images without editing each one by hand. Optionally strip the background through your own rembg service, or keep only the primary image and discard gallery extras.',
    bullets: [
      'Optional background removal',
      'Primary image only',
      'Self-hosted rembg',
      'Applies on import & save',
    ],
  },
  {
    icon: TrendingDown,
    title: 'Target Prices',
    description:
      'Record what a product costs today and the price you are waiting for. Price history appears only when a refresh provider is configured, and unknown values stay empty.',
    bullets: [
      'Per-item target price',
      'Honest unknown values',
      'History when enabled',
      'No fake discounts',
    ],
  },
  {
    icon: Key,
    title: 'Secure Authentication',
    description:
      'Create an account with a username, an email address, GitHub or Google, then sign in with any of them. Sessions are database-backed with Argon2id password hashing.',
    bullets: [
      'Username or email signup',
      'GitHub & Google OAuth',
      'Database-backed sessions',
      'Open registration',
    ],
  },
  {
    icon: Shield,
    title: 'Privacy & Security',
    description:
      'Your data is yours. Private lists stay owner-scoped, published lists are opt-in and read-only, and uploaded images are limited to their owner or visible public-list items. No ads or tracking.',
    bullets: ['Owner-scoped data', 'Opt-in public pages', 'Scoped upload access', 'Self-hostable'],
  },
  {
    icon: Zap,
    title: 'Free Forever',
    description:
      'No subscriptions, premium tiers or paywalls. Every feature is available to every account, and the entire codebase is MIT licensed.',
    bullets: ['Zero cost', 'No feature gating', 'MIT licensed', 'Community supported'],
  },
];

export default function FeaturesPage() {
  return (
    <div className="flex flex-col">
      <section className="border-border border-b py-18 sm:py-24">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Features
            </Badge>
            <h1 className="text-foreground text-4xl leading-[1.02] tracking-[-0.04em] text-balance sm:text-5xl md:text-6xl">
              Find it. Save it. <span className="text-accent">Keep it.</span>
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">
              Scrape a product link, search a provider, or add it by hand — then keep the list
              private or publish one read-only page. No clutter, no catalogue, no invented data.
            </p>
          </AnimatedSection>
        </div>
      </section>

      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <AnimatedSection key={f.title} variant="fade-up" delay={60 + (i % 3) * 50}>
                <article className="border-border bg-card hover:border-border-hover flex h-full flex-col gap-3 rounded-lg border p-5 transition-colors">
                  <span className="bg-surface text-accent flex h-9 w-9 items-center justify-center rounded-md">
                    <f.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <h2 className="text-foreground mt-1 text-base font-semibold">{f.title}</h2>
                  <p className="text-muted-foreground text-sm leading-relaxed">{f.description}</p>
                  <ul className="mt-auto space-y-1.5 pt-2">
                    {f.bullets.map((b) => (
                      <li key={b} className="text-muted-foreground flex items-center gap-2 text-xs">
                        <span className="bg-accent h-1 w-1 shrink-0 rounded-full" />
                        {b}
                      </li>
                    ))}
                  </ul>
                </article>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      <section className="border-border border-t py-16 text-center">
        <AnimatedSection variant="fade-up">
          <h2 className="text-foreground text-2xl sm:text-3xl">Start with one product.</h2>
          <p className="text-muted-foreground mt-3">
            DerList is in Open Beta and open to everyone. No invitation or approval is needed.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/register">
                Create free account <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        </AnimatedSection>
      </section>
    </div>
  );
}
