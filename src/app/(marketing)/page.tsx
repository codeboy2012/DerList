import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Globe2,
  Link2,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { GithubIcon } from '@/components/ui/brand-icons';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';

export const metadata: Metadata = {
  title: `${siteConfig.name} — ${siteConfig.tagline}`,
  description:
    'A dark, minimal wishlist with product scraping, provider lookup and manual entry. Keep lists private or publish them read-only.',
};

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="border-border relative overflow-hidden border-b">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.2]"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
            backgroundSize: '72px 72px',
            maskImage: 'linear-gradient(to bottom, black, transparent 78%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black, transparent 78%)',
          }}
        />
        <Container className="relative grid items-center gap-12 py-14 sm:py-20 lg:min-h-[36rem] lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              Open beta · Product wishlist
            </p>

            <h1 className="text-foreground mt-5 text-5xl leading-[0.98] tracking-[-0.04em] text-balance sm:text-6xl lg:text-7xl">
              Find it anywhere.
              <br />
              Keep it <span className="text-accent">here.</span>
            </h1>

            <p className="text-muted-foreground mt-6 max-w-xl text-base leading-relaxed sm:text-lg">
              Paste a product link and scrape the details, look it up through a provider, or add it
              manually. Keep the list private, or publish one read-only page when someone asks what
              you want.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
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

            <div className="border-border text-muted-foreground mt-10 flex flex-wrap gap-x-7 gap-y-2 border-t pt-5 text-xs">
              <span>Private by default</span>
              <span>Free forever</span>
              <span>Open source</span>
              <span>Self-hostable</span>
            </div>
          </div>

          {/* Quick capture */}
          <div className="lg:col-span-5">
            <div className="border-border bg-card rounded-xl border p-1.5">
              <div className="border-border flex items-center justify-between border-b px-4 py-3">
                <span className="text-foreground text-sm font-medium">Quick add</span>
                <span className="text-muted-foreground font-mono text-[10px] tracking-[0.12em] uppercase">
                  3 ways
                </span>
              </div>

              <div className="divide-border divide-y">
                {captureModes.map((mode, index) => (
                  <div key={mode.title} className="flex items-start gap-3 px-4 py-4">
                    <span className="bg-accent/10 text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
                      <mode.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-foreground text-sm font-medium">{mode.title}</p>
                        <span className="text-muted-foreground font-mono text-[10px]">
                          0{index + 1}
                        </span>
                      </div>
                      <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                        {mode.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-border bg-surface mt-1.5 rounded-lg border px-4 py-3">
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Missing fields stay empty. DerList never invents a price, brand or specification.
                </p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Features */}
      <section id="features" className="border-border border-b py-18 sm:py-24">
        <Container className="grid gap-10 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-4">
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              01 / What it does
            </p>
            <h2 className="text-foreground mt-3 text-3xl leading-tight sm:text-4xl">
              Three ways in.
              <br />
              One list out.
            </h2>
            <p className="text-muted-foreground mt-4 max-w-sm text-sm leading-relaxed">
              No dashboard theatre. Capture a product, keep the details that matter, and decide what
              it is worth before you buy.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-6 gap-2">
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
                  className="border-border group grid gap-2.5 border-b py-5 sm:grid-cols-[2.5rem_1fr_1.6fr] sm:items-start sm:gap-6"
                >
                  <span className="text-muted-foreground font-mono text-[10px] tracking-[0.1em]">
                    0{index + 1}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <feature.icon className="text-accent h-4 w-4 shrink-0" aria-hidden />
                    <h3 className="text-foreground text-sm font-medium">{feature.title}</h3>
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

      {/* Public lists */}
      <section className="border-border bg-surface/40 border-b py-18 sm:py-24">
        <Container className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              02 / Private by default
            </p>
            <h2 className="text-foreground mt-3 text-3xl leading-tight sm:text-4xl">
              Share one list.
              <br />
              Not your whole account.
            </h2>
            <p className="text-muted-foreground mt-4 max-w-lg text-sm leading-relaxed">
              Every collection starts private. Publish one and visitors get a clean read-only page
              with its own URL — no editing controls, no profile, and no catalogue of everyone
              else&apos;s lists. Each product page stays inside that list.
            </p>

            <ul className="mt-7 grid gap-2.5 sm:grid-cols-2">
              {publicHighlights.map((item) => (
                <li key={item} className="text-muted-foreground flex items-start gap-2 text-sm">
                  <CheckCircle2 className="text-accent mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-border bg-card rounded-lg border p-5 sm:p-7">
            <div className="flex items-center gap-2">
              <Globe2 className="text-accent h-4 w-4" aria-hidden />
              <span className="text-accent font-mono text-[10px] tracking-[0.16em] uppercase">
                Published list
              </span>
            </div>
            <p className="text-foreground mt-4 text-2xl leading-tight">Things I still want.</p>
            <p className="text-muted-foreground mt-1 text-sm">A public list by @mara</p>
            <div className="border-border divide-border mt-5 divide-y border-y">
              {publicListItems.map((item, index) => (
                <div key={item} className="flex items-center justify-between gap-3 py-3">
                  <span className="text-foreground text-sm">{item}</span>
                  <span className="text-muted-foreground font-mono text-[10px]">0{index + 1}</span>
                </div>
              ))}
            </div>
            <div className="text-muted-foreground mt-4 flex items-center justify-between text-xs">
              <span>4 items</span>
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" aria-hidden /> Read-only
              </span>
            </div>
            <div className="border-accent/25 bg-accent/5 text-accent mt-4 flex items-center justify-between rounded-md border px-3 py-2">
              <span className="font-mono text-[10px] tracking-[0.04em]">/mara/things-i-want</span>
              <Globe2 className="h-3.5 w-3.5" aria-hidden />
            </div>
          </div>
        </Container>
      </section>

      {/* Security */}
      <section className="border-border border-b py-18 sm:py-24">
        <Container>
          <div className="border-border bg-card rounded-lg border p-7 sm:p-10">
            <div className="grid gap-9 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
                  03 / Security
                </p>
                <h2 className="text-foreground mt-3 text-3xl leading-tight sm:text-4xl">
                  Private. Public on purpose.
                </h2>
                <p className="text-muted-foreground mt-4 max-w-md text-sm leading-relaxed">
                  Argon2id password hashing, database-backed sessions with hashed tokens, PKCE
                  OAuth, HttpOnly cookies and rate-limited registration. Public pages are opt-in,
                  read-only and scoped to one list.
                </p>
                <Button asChild size="sm" variant="outline" className="mt-6 gap-2">
                  <Link href="/security">
                    Read the security notes <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </Button>
              </div>

              <div className="lg:col-span-7">
                <div className="bg-border grid gap-px overflow-hidden rounded-md sm:grid-cols-2">
                  {securityHighlights.map((highlight) => (
                    <div
                      key={highlight}
                      className="text-foreground bg-surface flex items-center gap-2 px-4 py-4 text-sm"
                    >
                      <ShieldCheck className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden />
                      {highlight}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Open source */}
      <section className="border-border border-b py-18 sm:py-24">
        <Container className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              04 / Open source
            </p>
            <h2 className="text-foreground mt-3 text-3xl leading-tight sm:text-5xl">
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
            <div className="mt-5 flex flex-wrap gap-3">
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

      {/* FAQ */}
      <section id="faq" className="border-border border-b py-18 sm:py-24">
        <Container className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-accent font-mono text-[10px] tracking-[0.18em] uppercase">
              05 / Questions
            </p>
            <h2 className="text-foreground mt-3 text-3xl leading-tight sm:text-4xl">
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
                  <summary className="text-foreground flex items-center justify-between gap-4 py-4 text-sm font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="text-accent font-mono text-lg transition-transform duration-200 group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="text-muted-foreground max-w-2xl pb-4 text-sm leading-relaxed">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Closing */}
      <section className="py-16 sm:py-20">
        <Container className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-muted-foreground font-mono text-[10px] tracking-[0.18em] uppercase">
              The first list
            </p>
            <h2 className="text-foreground mt-2 text-3xl leading-tight sm:text-4xl">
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

const captureModes = [
  {
    icon: Link2,
    title: 'Paste a link',
    description: 'Scrape the title, image, price and brand from the product page.',
  },
  {
    icon: Search,
    title: 'Look it up',
    description: 'Search a connected shopping provider, review the match, then save it.',
  },
  {
    icon: Plus,
    title: 'Add by hand',
    description: 'Type only what you know. No URL, account or extension required.',
  },
];

const coreFeatures = [
  {
    icon: Link2,
    title: 'Smart product import',
    description:
      'Paste any product URL and keep the title, image, price and brand the page actually provides.',
  },
  {
    icon: Search,
    title: 'Product lookup',
    description:
      'Search a configured shopping provider when you do not have a URL, review the match, then save it.',
  },
  {
    icon: Plus,
    title: 'Manual adding',
    description:
      'Add a product by hand when a page cannot be read. Empty fields stay empty — nothing is invented.',
  },
  {
    icon: Globe2,
    title: 'Private or public',
    description:
      'Keep a collection private or publish one read-only page with per-item product pages. No public profile.',
  },
  {
    icon: Sparkles,
    title: 'Image controls',
    description:
      'Remove a background through your own rembg service, or keep only the primary image and drop the rest.',
  },
  {
    icon: TrendingDown,
    title: 'Target prices',
    description:
      'Record what a product costs and the price you are waiting for. Price history appears when a provider is configured.',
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
  'Opt-in public pages',
];

const publicListItems = [
  'Brass desk lamp',
  'Studio headphones',
  'Walnut monitor riser',
  'Field notebook',
];

const faqs = [
  {
    q: 'How do I add a product?',
    a: 'Paste a product URL and DerList scrapes the page metadata, search a configured shopping provider, or add the product manually. No browser extension is required.',
  },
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
