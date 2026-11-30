import type { Metadata } from 'next';
import { ArrowRight, HelpCircle, MessageSquare } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { GithubIcon } from '@/components/ui/brand-icons';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Contact — ${siteConfig.name}`,
  description: 'Get in touch with the DerList team — support, feedback, and community.',
};

const channels = [
  {
    icon: GithubIcon,
    title: 'GitHub',
    description: 'Report bugs, request features, or browse the source code.',
    action: 'View Repository',
    href: siteConfig.links.github,
    external: true,
  },
  {
    icon: MessageSquare,
    title: 'GitHub Discussions',
    description: 'Ask questions, share ideas, or connect with the community.',
    action: 'Join Discussion',
    href: `${siteConfig.links.github}/discussions`,
    external: true,
  },
  {
    icon: HelpCircle,
    title: 'FAQ',
    description: 'Find quick answers to common questions about DerList.',
    action: 'View FAQ',
    href: '/#faq',
    external: false,
  },
];

export default function ContactPage() {
  return (
    <div className="flex flex-col">
      <section className="border-border border-b py-18 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Contact
            </Badge>
            <h1 className="text-foreground text-4xl leading-[1.02] tracking-[-0.04em] sm:text-5xl">
              Get in touch.
            </h1>
            <p className="text-muted-foreground mt-4 text-lg">
              Have a question, found a bug, or want to contribute? Here&apos;s how to reach us.
            </p>
          </AnimatedSection>
        </div>
      </section>

      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="flex flex-col gap-4">
            {channels.map((channel, i) => (
              <AnimatedSection key={channel.title} variant="fade-up" delay={i * 80}>
                <a
                  href={channel.href}
                  target={channel.external ? '_blank' : undefined}
                  rel={channel.external ? 'noopener noreferrer' : undefined}
                  className="group border-border bg-card hover:border-border-hover hover:bg-card-hover hover-lift flex items-center gap-5 rounded-lg border p-6 transition-all"
                >
                  <span className="bg-accent/10 text-accent flex h-12 w-12 shrink-0 items-center justify-center rounded-md">
                    <channel.icon className="h-5 w-5" />
                  </span>
                  <div className="flex-1">
                    <h2 className="text-foreground text-sm font-semibold">{channel.title}</h2>
                    <p className="text-muted-foreground mt-0.5 text-xs">{channel.description}</p>
                  </div>
                  <span className="text-accent hidden shrink-0 items-center gap-1 text-xs font-medium opacity-0 transition-opacity group-hover:opacity-100 sm:flex">
                    {channel.action}
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </a>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
