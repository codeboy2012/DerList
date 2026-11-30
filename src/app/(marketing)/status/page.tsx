import type { Metadata } from 'next';
import { CheckCircle2 } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Status — ${siteConfig.name}`,
  description:
    'DerList service status — product capture, public lists, accounts, database and optional image tools.',
};

type ServiceStatus = 'operational' | 'optional';

const services: Array<{
  name: string;
  status: ServiceStatus;
  description: string;
}> = [
  {
    name: 'Website',
    status: 'operational',
    description: 'Marketing site and read-only public list pages',
  },
  {
    name: 'Application',
    status: 'operational',
    description: 'Dashboard, collections, product editor and archive',
  },
  {
    name: 'Authentication',
    status: 'operational',
    description: 'Sign-in, GitHub and Google OAuth, and sessions',
  },
  {
    name: 'Database',
    status: 'operational',
    description: 'PostgreSQL primary database',
  },
  {
    name: 'Product capture',
    status: 'operational',
    description: 'URL scraping, provider lookup and manual entry',
  },
  {
    name: 'Public lists & sharing',
    status: 'operational',
    description: 'Read-only pages and account invitations',
  },
  {
    name: 'Admin & API',
    status: 'operational',
    description: 'Internal management and data APIs',
  },
  {
    name: 'Image tools',
    status: 'optional',
    description: 'Background removal when IMAGE_REMOVAL_URL is configured',
  },
];

const statusConfig: Record<ServiceStatus, { label: string; color: string; bg: string }> = {
  operational: { label: 'Operational', color: 'text-success', bg: 'bg-success' },
  optional: { label: 'Optional', color: 'text-muted-foreground', bg: 'bg-muted' },
};

export default function StatusPage() {
  const coreServices = services.filter((service) => service.status === 'operational');
  const allOperational = coreServices.every((service) => service.status === 'operational');

  return (
    <div className="flex flex-col">
      <section className="border-border border-b py-18 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Status
            </Badge>
            <h1 className="text-foreground text-4xl leading-[1.02] tracking-[-0.04em] sm:text-5xl">
              What this build runs.
            </h1>
            <p className="text-muted-foreground mx-auto mt-4 max-w-lg text-sm leading-relaxed">
              The services behind product capture, private and public lists, and optional image
              tools.
            </p>
            {allOperational && (
              <div className="border-success/30 bg-success/5 mx-auto mt-6 inline-flex items-center gap-2 rounded-md border px-3 py-1.5">
                <CheckCircle2 className="text-success h-4 w-4" aria-hidden />
                <span className="text-success text-xs font-medium">Core services operational</span>
              </div>
            )}
          </AnimatedSection>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <div className="border-border divide-border divide-y rounded-lg border">
            {services.map((service, i) => {
              const config = statusConfig[service.status];
              return (
                <AnimatedSection key={service.name} variant="fade-up" delay={i * 30}>
                  <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-foreground text-sm font-medium">{service.name}</span>
                      <span className="text-muted-foreground text-xs leading-relaxed">
                        {service.description}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={`h-1.5 w-1.5 rounded-full ${config.bg}`} />
                      <span className={`text-xs font-medium ${config.color}`}>{config.label}</span>
                    </div>
                  </div>
                </AnimatedSection>
              );
            })}
          </div>

          <p className="text-muted-foreground mt-4 text-xs leading-relaxed">
            This page reflects the services available in the current build, not a live uptime
            monitor. Image tools are optional and require a self-hosted rembg endpoint.
          </p>
        </div>
      </section>
    </div>
  );
}
