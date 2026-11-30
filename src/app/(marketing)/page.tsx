import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Globe2,
  Heart,
  Link2,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { GithubIcon } from '@/components/ui/brand-icons';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';

export const metadata: Metadata = {
  title: `${siteConfig.name} — ${siteConfig.tagline}`,
  description:
    'A private, open-source wishlist and personal product organizer. Keep a list for yourself or publish one for the people who ask what you want.',
};

export default function HomePage() {
  return (
    <>
      {/* ═══════════════ MASTHEAD / HERO ═══════════════ */}
      <section className="border-border relative overflow-hidden border-b">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
            backgroundSize: '96px 96px',
            maskImage: 'linear-gradient(to bottom, black, transparent 75%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black, transparent 75%)',
          }}
        />
        <Container className="relative grid items-center gap-14 py-16 sm:py-20 lg:min-h-[calc(100svh-5rem)] lg:grid-cols-12 lg:gap-10 lg:py-24">
          <div className="lg:col-span-7">
            <p className="text-accent font-mono text-[11px] tracking-[0.2em] uppercase">
              Open beta · Issue 01
            </p>

            <h1 className="text-foreground mt-6 text-6xl leading-[0.94] tracking-[-0.03em] text-balance sm:text-7xl lg:text-[6.5rem]">
              Keep the things
              <br />
              worth <em className="text-accent not-italic">wanting.</em>
            </h1>

            <p className="text-muted-foreground mt-7 max-w-xl text-base leading-relaxed sm:text-lg">
              DerList is a quiet, fast home for the products you are saving for. Keep the list
              private, or publish it so the people who ask what you want can actually see it.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="gap-2">
                <Link href="/register">
                  Start a list
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/login">Sign in</Link>
              </Button>
            </div>

            <div className="border-border text-muted-foreground mt-12 flex flex-wrap gap-x-8 gap-y-3 border-t pt-5 font-mono text-[10px] tracking-[0.12em] uppercase">
              <span>Free forever</span>
              <span>No ads</span>
              <span>MIT licensed</span>
              <span>Self-hostable</span>
            </div>
          </div>

          {/* A specimen list, built in CSS rather than stock art. */}
          <div className="lg:col-span-5">
            <div className="border-border bg-card relative rounded-lg border shadow-[8px_8px_0_var(--border)]">
              <div className="border-border flex items-center justify-between border-b px-5 py-3">
                <span className="text-muted-foreground font-mono text-[10px] tracking-[0.16em] uppercase">
                  Specimen list
                </span>
                <span className="text-muted-foreground font-mono text-[10px] tracking-[0.16em] uppercase">
                  No. 001
                </span>
              </div>

              <div className="px-5 py-6 sm:px-6">
                <p className="text-muted-foreground font-mono text-[10px] tracking-[0.14em] uppercase">
                  A public wishlist by @mara
                </p>
                <h2 className="text-foreground mt-2 text-4xl leading-none">Studio, slowly.</h2>

                <ul className="border-border divide-border mt-7 divide-y border-y">
                  {specimenItems.map((item, index) => (
                    <li key={item.name} className="flex items-center gap-3 py-3.5">
                      <span className="text-muted-foreground w-6 font-mono text-[10px]">
                        0{index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-foreground truncate text-sm font-semibold">
                          {item.name}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">{item.brand}</p>
                      </div>
                      <span className="text-foreground font-mono text-[11px]">{item.price}</span>
                    </li>
                  ))}
                </ul>

                <div className="text-muted-foreground mt-4 flex items-center justify-between font-mono text-[10px] tracking-[0.1em] uppercase">
                  <span>4 items</span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" aria-hidden /> Read-only
                  </span>
                </div>

                <div className="border-accent/30 bg-accent/5 text-accent mt-5 flex items-center justify-between rounded-md border px-3 py-2">
                  <span className="font-mono text-[10px] tracking-[0.08em]">
                    derlist.app/mara/studio
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ═══════════════ FEATURES ═══════════════ */}
      <section id="features" className="border-border border-b py-20 sm:py-28">
        <Container className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-4">
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              01 / What&apos;s inside
            </p>
            <h2 className="text-foreground mt-4 text-4xl leading-tight sm:text-5xl">
              A small set of tools, made properly.
            </h2>
            <p className="text-muted-foreground mt-5 max-w-sm text-sm leading-relaxed">
              No dashboard theatre. Just the parts you need to remember a product, decide what it is
              worth, and keep it until the moment is right.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-7 gap-2">
              <Link href="/features">
                See all features <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </Button>
          </div>

          <div className="lg:col-span-8">
            <div className="border-border border-t">
              {coreFeatures.map((feature, index) => (
                <div
                  key={feature.title}
                  className="border-border group grid gap-3 border-b py-6 sm:grid-cols-[3rem_1fr_1.4fr] sm:items-start sm:gap-6"
                >
                  <span className="text-muted-foreground font-mono text-[10px] tracking-[0.1em]">
                    0{index + 1}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <feature.icon className="text-accent h-4 w-4 shrink-0" aria-hidden />
                    <h3 className="text-foreground text-sm font-semibold">{feature.title}</h3>
                  </div>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* ═══════════════ PUBLIC LISTS ═══════════════ */}
      <section className="border-border bg-surface/40 border-b py-20 sm:py-28">
        <Container className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              02 / Private by default
            </p>
            <h2 className="text-foreground mt-4 text-4xl leading-tight sm:text-5xl">
              Share the list.
              <br />
              Not your whole account.
            </h2>
            <p className="text-muted-foreground mt-5 max-w-lg text-sm leading-relaxed">
              Every collection starts private. When you publish one, visitors get a clean read-only
              page with its own URL — no editing controls, no account details, and no catalogue of
              everyone else&apos;s lists. Each product also gets a page inside that list, and only
              inside that list.
            </p>

            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {publicHighlights.map((item) => (
                <li key={item} className="text-muted-foreground flex items-start gap-2 text-sm">
                  <CheckCircle2 className="text-accent mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-border bg-card rounded-lg border p-6 sm:p-8">
            <div className="flex items-center gap-2">
              <Globe2 className="text-accent h-4 w-4" aria-hidden />
              <span className="text-accent font-mono text-[10px] tracking-[0.16em] uppercase">
                Public wishlist
              </span>
            </div>
            <p className="text-foreground mt-5 text-3xl leading-tight">The quiet wishlist.</p>
            <p className="text-muted-foreground mt-2 text-sm">A public list by Mara Lindqvist</p>
            <div className="border-border divide-border mt-6 divide-y border-y">
              {['Desk lamp — warm brass', 'Mechanical keyboard — 75%', 'Linen apron — stone'].map(
                (item, index) => (
                  <div key={item} className="flex items-center justify-between gap-3 py-3">
                    <span className="text-foreground text-sm">{item}</span>
                    <span className="text-muted-foreground font-mono text-[10px]">
                      0{index + 1}
                    </span>
                  </div>
                )
              )}
            </div>
            <div className="text-muted-foreground mt-5 flex items-center justify-between font-mono text-[10px] tracking-[0.1em] uppercase">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3" aria-hidden /> Shared with 3
              </span>
              <span className="inline-flex items-center gap-1">
                <Heart className="h-3 w-3" aria-hidden /> 12 saved
              </span>
            </div>
          </div>
        </Container>
      </section>

      {/* ═══════════════ SECURITY ═══════════════ */}
      <section className="border-border border-b py-20 sm:py-28">
        <Container>
          <div className="bg-foreground text-background rounded-lg p-8 sm:p-12">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="text-background/60 font-mono text-[10px] tracking-[0.18em] uppercase">
                  03 / Security
                </p>
                <h2 className="text-background mt-4 text-4xl leading-tight sm:text-5xl">
                  Your data is not the product.
                </h2>
                <p className="text-background/70 mt-5 max-w-md text-sm leading-relaxed">
                  Argon2id password hashing, database-backed sessions with hashed tokens, PKCE
                  OAuth, HttpOnly cookies and rate-limited registration. Self-host it and the
                  database is yours alone.
                </p>
                <Button asChild size="sm" variant="outline" className="mt-7 gap-2">
                  <Link href="/security">
                    Read the security notes <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </Button>
              </div>

              <div className="lg:col-span-7">
                <div className="grid gap-px overflow-hidden rounded-md bg-white/10 sm:grid-cols-2">
                  {securityHighlights.map((highlight) => (
                    <div
                      key={highlight}
                      className="text-background flex items-center gap-2 bg-black/20 px-4 py-4 text-sm"
                    >
                      <ShieldCheck className="text-background/60 h-4 w-4 shrink-0" aria-hidden />
                      {highlight}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ═══════════════ OPEN SOURCE ═══════════════ */}
      <section className="border-border border-b py-20 sm:py-28">
        <Container className="grid gap-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              04 / Open source
            </p>
            <h2 className="text-foreground mt-4 text-4xl leading-[1.05] sm:text-6xl">
              Built in public.
              <br />
              <span className="text-muted-foreground">Owned by nobody.</span>
            </h2>
          </div>
          <div className="lg:col-span-4">
            <p className="text-muted-foreground text-sm leading-relaxed">
              MIT licensed, self-hostable, and open to contributions. Read the code, run it on your
              own machine, or fork it and make it yours.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="sm" className="gap-2">
                <a href={siteConfig.links.github} target="_blank" rel="noopener noreferrer">
                  <GithubIcon className="h-4 w-4" /> View on GitHub
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/open-source">Learn more</Link>
              </Button>
            </div>
          </div>
        </Container>
      </section>

      {/* ═══════════════ FAQ ═══════════════ */}
      <section className="border-border border-b py-20 sm:py-28">
        <Container className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              05 / Questions
            </p>
            <h2 className="text-foreground mt-4 text-4xl leading-tight sm:text-5xl">
              The short answers.
            </h2>
          </div>
          <div className="lg:col-span-8">
            <div className="border-border border-t">
              {faqs.map((item) => (
                <details
                  key={item.q}
                  className="group border-border border-b [&_summary]:cursor-pointer"
                >
                  <summary className="text-foreground flex items-center justify-between gap-4 py-5 text-sm font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="text-accent font-mono text-lg transition-transform duration-200 group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="text-muted-foreground max-w-2xl pb-5 text-sm leading-relaxed">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* ═══════════════ CLOSING ═══════════════ */}
      <section className="py-20 sm:py-24">
        <Container className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-muted-foreground font-mono text-[10px] tracking-[0.18em] uppercase">
              The first list
            </p>
            <h2 className="text-foreground mt-2 text-4xl leading-tight sm:text-5xl">
              What do you want?
            </h2>
          </div>
          <Button asChild size="lg" className="gap-2">
            <Link href="/register">
              Create a free account <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
        </Container>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: siteConfig.name,
            url: siteConfig.url,
            description: siteConfig.description,
            applicationCategory: 'ShoppingApplication',
            operatingSystem: 'Any',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
            isAccessibleForFree: true,
          }),
        }}
      />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Data
// ─────────────────────────────────────────────────────────────────────────────

const specimenItems = [
  { name: 'Brass desk lamp', brand: 'Anglepoise', price: '184.00' },
  { name: 'Studio headphones', brand: 'Sennheiser', price: '299.00' },
  { name: 'Walnut monitor riser', brand: 'Grovemade', price: '120.00' },
  { name: 'Field notebook', brand: 'Nomad', price: '24.00' },
];

const coreFeatures = [
  {
    icon: Heart,
    title: 'Private collections',
    description:
      'Unlimited lists with their own icon and colour. Keep everything to yourself until you decide otherwise.',
  },
  {
    icon: Link2,
    title: 'Smart product import',
    description:
      'Paste any product URL and keep the title, image, price and brand the page actually provides.',
  },
  {
    icon: TrendingDown,
    title: 'Target prices',
    description:
      'Write down the price you are waiting for and see it beside the current price on every item.',
  },
  {
    icon: Search,
    title: 'Product lookup',
    description:
      'Search a connected provider when you do not have a URL, review the match, then save it.',
  },
  {
    icon: Globe2,
    title: 'Public lists, on purpose',
    description:
      'Publish one collection as a read-only page with its own URL and per-item product pages. Everything else stays private.',
  },
  {
    icon: Sparkles,
    title: 'Image controls',
    description:
      'Optionally remove the background from a product image, or keep only the primary image and drop the rest.',
  },
];

const publicHighlights = [
  'Read-only for visitors',
  'Per-item product pages',
  'No public account profile',
  'Revoke access any time',
];

const securityHighlights = [
  'Argon2id hashing',
  'Database-backed sessions',
  'PKCE OAuth',
  'HttpOnly cookies',
  'Rate-limited signup',
  'Self-hostable',
];

const faqs = [
  {
    q: 'Is DerList really free?',
    a: 'Yes — forever. No subscriptions, no premium plans, no advertisements and no paywalls.',
  },
  {
    q: 'Can other people see my wishlists?',
    a: 'Only if you publish a collection or invite someone to it. Private lists are visible to your account alone, and there is no public catalogue of users or lists.',
  },
  {
    q: 'Can I share a single product?',
    a: 'Each item on a public list has its own page under that list. The page only exists inside its wishlist — there is no global product directory.',
  },
  {
    q: 'Can I self-host DerList?',
    a: 'Absolutely. DerList is open source and designed to run with Docker Compose on your own hardware.',
  },
  {
    q: 'Which stores are supported?',
    a: 'DerList is store-agnostic. Import works with any site that publishes standard product metadata, and you can always add an item by hand.',
  },
];
