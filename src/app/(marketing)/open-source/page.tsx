import type { Metadata } from 'next';
import { BookOpen, Code, GitPullRequest, Heart, Scale, Users } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { GithubIcon } from '@/components/ui/brand-icons';
import { Button } from '@/components/ui/Button';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Open Source — ${siteConfig.name}`,
  description: 'DerList is fully open source under the MIT license. Learn how to contribute.',
};

export default function OpenSourcePage() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="border-border border-b py-24 sm:py-32">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Open Source
            </Badge>
            <h1 className="text-foreground text-4xl font-bold tracking-tight sm:text-5xl">
              Built in public. Owned by everyone.
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-lg">
              DerList is fully open source under the MIT license. The entire codebase is public,
              auditable, and community-driven.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="gap-2">
                <a href={siteConfig.links.github} target="_blank" rel="noopener noreferrer">
                  <GithubIcon className="h-4 w-4" /> View on GitHub
                </a>
              </Button>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* Why Open Source */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-center text-2xl font-bold sm:text-3xl">
              Why Open Source?
            </h2>
          </AnimatedSection>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {reasons.map((r, i) => (
              <AnimatedSection key={r.title} variant="fade-up" delay={80 + i * 60}>
                <div className="border-border bg-card flex flex-col gap-3 rounded-lg border p-6">
                  <r.icon className="text-accent h-5 w-5" />
                  <h3 className="text-foreground text-sm font-semibold">{r.title}</h3>
                  <p className="text-muted-foreground text-xs leading-relaxed">{r.description}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* Tech Stack */}
      <section className="border-border bg-surface/30 border-t py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-2xl font-bold sm:text-3xl">Tech Stack</h2>
            <p className="text-muted-foreground mt-3">Modern, production-ready technologies.</p>
          </AnimatedSection>
          <AnimatedSection variant="fade-up" delay={100}>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              {stack.map((tech) => (
                <span
                  key={tech}
                  className="border-border bg-card text-foreground rounded-lg border px-3 py-1.5 text-xs font-medium"
                >
                  {tech}
                </span>
              ))}
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* Contributing */}
      <section className="border-border border-t py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-2xl font-bold sm:text-3xl">Contributing</h2>
            <p className="text-muted-foreground mx-auto mt-3 max-w-lg">
              Contributions of all sizes are welcome — from fixing typos to building entire
              features.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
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
    title: 'Self-Host',
    description: 'Run your own instance with Docker. Full control over your deployment.',
  },
  {
    icon: BookOpen,
    title: 'Learning',
    description: 'A real production codebase that others can learn from and build upon.',
  },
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
