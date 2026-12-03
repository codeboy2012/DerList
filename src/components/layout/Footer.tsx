import Link from 'next/link';
import { getCurrentYear } from '@/lib/format';
import { siteConfig } from '@/lib/site-config';
import { GithubIcon } from '@/components/ui/brand-icons';
import { Container } from '@/components/ui/Container';
import { Logo } from '@/components/ui/Logo';

const footerLinks = [
  {
    title: 'Product',
    links: [
      { label: 'Features', href: '/features' },
      { label: 'Roadmap', href: '/roadmap' },
      { label: 'Changelog', href: '/changelog' },
      { label: 'Status', href: '/status' },
    ],
  },
  {
    title: 'Developers',
    links: [
      { label: 'Open Source', href: '/open-source' },
      { label: 'Security', href: '/security' },
      { label: 'GitHub', href: siteConfig.links.github, external: true },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Contact', href: '/contact' },
      { label: 'Create Account', href: '/register' },
      { label: 'Open Beta', href: '/changelog' },
    ],
  },
];

/**
 * Footer — an index page for the public site.
 */
export function Footer() {
  return (
    <footer className="border-border bg-background border-t">
      <Container className="pt-16 pb-32">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo size="sm" />
            <p className="text-muted-foreground mt-5 max-w-sm text-sm leading-relaxed">
              {siteConfig.description}
            </p>
            <p className="text-muted-foreground mt-4 font-mono text-[10px] tracking-[0.16em] uppercase">
              Free forever · Open source forever
            </p>
            <div className="mt-6 flex items-center gap-3">
              <a
                href={siteConfig.links.github}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="DerList on GitHub"
                className="border-border text-muted-foreground hover:border-border-hover hover:text-foreground inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors"
              >
                <GithubIcon className="h-4 w-4" />
              </a>
            </div>
          </div>

          {footerLinks.map((group) => (
            <div key={group.title} className="md:col-span-2">
              <h3 className="text-muted-foreground font-mono text-[10px] tracking-[0.16em] uppercase">
                {group.title}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    {'external' in link && link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-foreground hover:text-accent text-sm transition-colors"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="text-foreground hover:text-accent text-sm transition-colors"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-border mt-14 flex flex-col items-start justify-between gap-3 border-t pt-6 sm:flex-row sm:items-center">
          <p className="text-muted-foreground font-mono text-[10px] tracking-[0.08em] uppercase">
            &copy; {getCurrentYear()} {siteConfig.name} · MIT Licensed
          </p>
          <p className="text-muted-foreground font-mono text-[10px] tracking-[0.08em] uppercase">
            Next.js / Tailwind / TypeScript
          </p>
        </div>
      </Container>
    </footer>
  );
}
