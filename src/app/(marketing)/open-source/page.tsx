import type { Metadata } from 'next';
import { BookOpen, Code, GitPullRequest, Heart, Scale, Users } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { GithubIcon } from '@/components/ui/brand-icons';
import { Button } from '@/components/ui/Button';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Open Source — ${siteConfig.name}`,
  description:
    'DerList is fully open source under the MIT license — product scraping, lookup, manual entry, public lists and image tools included.',
};

const reasons = [
  {
    icon: Scale,
    title: 'Transparency',
    description: 'Every line of code is public. No hidden trackers, no secret data collection.',
  },
  {
    icon: Users,
    title: 'Community',
    description: 'Anyone can contribute improvements, report bugs, or suggest features.',
  },
  {
    icon: GitPullRequest,
    title: 'Quality',
    description: 'Open code gets more eyes, more testing, and better quality over time.',
  },
  {
    icon: Heart,
    title: 'Trust',
    description: 'Users can verify exactly what the software does with their data.',
  },
  {
    icon: Code,
    title: 'Self-host',
    description: 'Run your own instance with Docker. Full control over your deployment.',
  },
  {
    icon: BookOpen,
    title: 'Learning',
    description: 'A real production codebase that others can learn from and build upon.',
  },
];

const capabilities = [
  'URL import & scraping',
  'Provider lookup',
  'Manual entry',
  'Private & public lists',
  'Image controls',
  'Target prices',
];

const stack = [
  'Next.js 16',
  'React 19',
  'TypeScript',
  'Prisma 7',
  'PostgreSQL',
  'Tailwind CSS 4',
  'Arctic (OAuth)',
  'Argon2id',
  'Zod',
  'Docker',
  'Caddy',
];

export default function OpenSourcePage() {
  return (
    <div className="flex flex-col">
      <section className="border-border border-b py-18 sm:py-24">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Open Source
            </Badge>
            <h1 className="text-foreground text-4xl leading-[1.02] tracking-[-0.04em] text-balance sm:text-5xl">
              Built in public. Owned by everyone.
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
              DerList is fully open source under the MIT license. Product scraping, lookup, manual
              entry, public lists and image tools are all in the same auditable codebase.
            </p>
            <div className="mt-7 flex justify-center">
              <Button asChild size="lg" className="gap-2">
                <a href={siteConfig.links.github} target="_blank" rel="noopener noreferrer">
                  <GithubIcon className="h-4 w-4" /> View on GitHub
                </a>
              </Button>
            </div>
          </AnimatedSection>
        </div>
      </section>

      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-2xl sm:text-3xl">Why open source?</h2>
          </AnimatedSection>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reasons.map((r, i) => (
              <AnimatedSection key={r.title} variant="fade-up" delay={50 + (i % 3) * 50}>
                <div className="border-border bg-card flex h-full flex-col gap-3 rounded-lg border p-5">
                  <r.icon className="text-accent h-4 w-4" aria-hidden />
                  <h3 className="text-foreground text-sm font-semibold">{r.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{r.description}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      <section className="border-border bg-surface/40 border-t py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-2xl sm:text-3xl">What ships today</h2>
            <p className="text-muted-foreground mt-2 text-sm">
              The current build is a product wishlist, not a marketplace.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {capabilities.map((capability) => (
                <span
                  key={capability}
                  className="border-border bg-card text-foreground rounded-md border px-2.5 py-1.5 text-xs"
                >
                  {capability}
                </span>
              ))}
            </div>
          </AnimatedSection>

          <AnimatedSection variant="fade-up" delay={80}>
            <h2 className="text-foreground mt-10 text-2xl sm:text-3xl">Tech stack</h2>
            <p className="text-muted-foreground mt-2 text-sm">
              Actual stack, no mystery. Self-host it with Docker.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {stack.map((tech) => (
                <span
                  key={tech}
                  className="border-border bg-card text-muted-foreground rounded-md border px-2.5 py-1.5 text-xs"
                >
                  {tech}
                </span>
              ))}
            </div>
          </AnimatedSection>
        </div>
      </section>

      <section className="border-border border-t py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-2xl sm:text-3xl">Contributing</h2>
            <p className="text-muted-foreground mx-auto mt-3 max-w-lg text-sm leading-relaxed">
              Contributions of all sizes are welcome — from fixing typos to building entire
              features.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button asChild variant="outline">
                <a
                  href={`${siteConfig.links.github}/issues`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Issues
                </a>
              </Button>
              <Button asChild variant="outline">
                <a
                  href={`${siteConfig.links.github}/pulls`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Pull Requests
                </a>
              </Button>
            </div>
          </AnimatedSection>
        </div>
      </section>
    </div>
  );
}
