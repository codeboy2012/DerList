import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Globe, Heart, Lock, Search } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `About — ${siteConfig.name}`,
  description:
    'The mission behind DerList — a dark, minimal product wishlist built around scraping, lookup and manual entry.',
};

const values = [
  {
    icon: Search,
    label: 'Product first',
    description:
      'Import, lookup and manual entry are built in. The list is the product, not a marketplace or a feed.',
  },
  {
    icon: Lock,
    label: 'Private by default',
    description:
      'Nothing is public unless you publish a list. Public pages are opt-in, read-only and scoped to one collection.',
  },
  {
    icon: Globe,
    label: 'Open source',
    description: 'MIT licensed. Fork it, audit it, self-host it. The community owns DerList.',
  },
  {
    icon: Heart,
    label: 'Free forever',
    description:
      'Every feature available to every user. No subscriptions, no ads, no premium tiers.',
  },
];

export default function AboutPage() {
  return (
    <div className="flex flex-col">
      <section className="border-border border-b py-18 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              About
            </Badge>
            <h1 className="text-foreground text-4xl leading-[1.02] tracking-[-0.04em] text-balance sm:text-5xl">
              A wishlist that gets out of the way.
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
              DerList is a dark, minimal place to keep the products you want from any store —
              pasted, looked up, or typed in by hand.
            </p>
          </AnimatedSection>
        </div>
      </section>

      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <AnimatedSection variant="fade-up">
            <div className="border-border bg-card rounded-lg border px-6 py-6 text-center sm:px-8">
              <p className="text-foreground text-lg leading-relaxed font-medium sm:text-xl">
                Find it anywhere. Keep it in one place.
              </p>
              <p className="text-muted-foreground mt-2 text-sm">The DerList mission</p>
            </div>
          </AnimatedSection>

          <AnimatedSection variant="fade-up" delay={100}>
            <div className="text-muted-foreground mt-10 space-y-5 text-sm leading-relaxed sm:text-base">
              <p>
                Most wishlist tools are tied to a single retailer, covered in ads, or built for a
                marketplace first. DerList is a list first. It works with any store that publishes
                standard product metadata, and it never guesses a field you did not provide.
              </p>
              <p>
                There are three ways to add a product. Paste a URL and DerList scrapes the page,
                search a configured shopping provider and review the match, or enter the details
                manually. No browser extension is required, and a product does not need a link.
              </p>
              <p>
                Collections start private. Publish one and visitors get a clean read-only page at
                its own URL, with each product page scoped to that list. Sharing is owner-controlled
                and can be revoked. Product image tools can remove a background through your own
                rembg service or keep only the primary image.
              </p>
              <p>
                Everything is <strong className="text-foreground">open source</strong>,{' '}
                <strong className="text-foreground">self-hostable</strong>, and{' '}
                <strong className="text-foreground">free forever</strong>. No venture capital, no
                investor pressure to monetize, and no advertising.
              </p>
            </div>
          </AnimatedSection>
        </div>
      </section>

      <section className="border-border bg-surface/40 border-t py-14 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-2xl sm:text-3xl">What we optimize for</h2>
          </AnimatedSection>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {values.map((v, i) => (
              <AnimatedSection key={v.label} variant="fade-up" delay={60 + i * 50}>
                <div className="border-border bg-card flex h-full gap-3 rounded-lg border p-5">
                  <span className="bg-accent/10 text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
                    <v.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-foreground text-sm font-semibold">{v.label}</h3>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                      {v.description}
                    </p>
                  </div>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      <section className="border-border border-t py-16 text-center">
        <AnimatedSection variant="fade-up">
          <h2 className="text-foreground text-2xl sm:text-3xl">Start with one product.</h2>
          <p className="text-muted-foreground mt-3">
            DerList is open to everyone. Create a free account and add something you actually want.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/register">
              Create free account <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
        </AnimatedSection>
      </section>
    </div>
  );
}
