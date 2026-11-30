import { Ban, Check } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

/**
 * Comparison data sourced from the README "Why DerList?" section.
 */
const problems = [
  'Locked behind subscriptions',
  'Filled with advertisements',
  'Closed source',
  'Limited to specific stores',
  'Poor mobile experience',
  'Slow interfaces',
  'No self-hosting',
  'Limited customisation',
];

const derListAdvantages = [
  'Completely free, forever',
  'Zero advertisements',
  'Fully open source (MIT)',
  'Store-agnostic — any product URL',
  'Mobile-first, beautiful UI',
  'Instant page loads',
  'Self-hostable by anyone',
  'Unlimited customisation',
];

/**
 * WhyDerListSection — side-by-side comparison of existing tools vs DerList.
 * Directly derived from the README "Why DerList?" section.
 */
export function WhyDerListSection() {
  return (
    <Section id="why" className="border-border border-t">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-6">
              Why {siteConfig.name}?
            </Badge>
          </AnimatedSection>
          <AnimatedSection variant="fade-up" delay={80}>
            <h2 className="text-foreground text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              The problems with everyone else.
            </h2>
          </AnimatedSection>
          <AnimatedSection variant="fade-up" delay={160}>
            <p className="text-muted-foreground mx-auto mt-4 max-w-xl text-lg">
              There are plenty of wishlist apps, shopping trackers, and PC builders — but almost all
              of them share the same limitations.
            </p>
          </AnimatedSection>
        </div>

        {/* Comparison cards */}
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          {/* Others */}
          <AnimatedSection variant="fade-left" delay={100}>
            <div className="border-border bg-card h-full rounded-lg border p-8">
              <h3 className="text-danger text-sm font-semibold tracking-widest uppercase">
                Existing tools
              </h3>
              <ul className="mt-6 space-y-4">
                {problems.map((problem) => (
                  <li
                    key={problem}
                    className="text-muted-foreground flex items-center gap-3 text-sm"
                  >
                    <span
                      aria-hidden
                      className="bg-danger/10 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full"
                    >
                      <Ban className="text-danger h-3 w-3" />
                    </span>
                    {problem}
                  </li>
                ))}
              </ul>
            </div>
          </AnimatedSection>

          {/* DerList */}
          <AnimatedSection variant="fade-right" delay={100}>
            <div className="border-accent/30 bg-accent/[0.03] ring-accent/10 h-full rounded-lg border p-8 ring-1">
              <h3 className="text-accent text-sm font-semibold tracking-widest uppercase">
                {siteConfig.name}
              </h3>
              <ul className="mt-6 space-y-4">
                {derListAdvantages.map((advantage) => (
                  <li key={advantage} className="text-foreground flex items-center gap-3 text-sm">
                    <span
                      aria-hidden
                      className="bg-success/10 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full"
                    >
                      <Check className="text-success h-3 w-3" />
                    </span>
                    {advantage}
                  </li>
                ))}
              </ul>
            </div>
          </AnimatedSection>
        </div>

        {/* Philosophy callout */}
        <AnimatedSection variant="fade-up" delay={200}>
          <div className="mx-auto mt-14 max-w-2xl text-center">
            <blockquote className="text-foreground text-lg font-medium italic">
              &ldquo;Powerful software should be free, beautiful, open, and accessible to
              everyone.&rdquo;
            </blockquote>
          </div>
        </AnimatedSection>
      </Container>
    </Section>
  );
}
