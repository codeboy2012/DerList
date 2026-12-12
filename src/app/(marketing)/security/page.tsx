import type { Metadata } from 'next';
import { Database, Image, Key, Lock, Share2, Shield, ShieldCheck, Wand2 } from 'lucide-react';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { AnimatedSection } from '@/components/coming-soon/AnimatedSection';

export const metadata: Metadata = {
  title: `Security — ${siteConfig.name}`,
  description:
    'How DerList protects your data — authentication, private collections, opt-in public lists, upload boundaries and image processing.',
};

const practices = [
  {
    icon: Key,
    title: 'Argon2id password hashing',
    description:
      'Passwords are hashed with Argon2id, the OWASP-recommended algorithm that resists GPU cracking and side-channel attacks. Plaintext passwords are never stored.',
  },
  {
    icon: Lock,
    title: 'Sessions and cookies',
    description:
      'Sessions are stored as SHA-256 hashed tokens in PostgreSQL. Cookies are HttpOnly, Secure in production and SameSite=Lax, with sliding-window renewal.',
  },
  {
    icon: ShieldCheck,
    title: 'OAuth with PKCE',
    description:
      'Google OAuth uses PKCE for code-exchange protection. GitHub OAuth uses state validation. Both prevent authorization code interception.',
  },
  {
    icon: Shield,
    title: 'Rate-limited sign-ups',
    description:
      'Account creation and invitation acceptance are rate-limited per IP, with a strict daily cap for custom domains. Public email providers such as Gmail use the per-IP limit, so one attacker cannot block normal sign-ups; a high fallback applies only when the proxy supplies no client IP. Sessions are issued only after validation, and an administrator can disable an account.',
  },
  {
    icon: Share2,
    title: 'Public pages are opt-in',
    description:
      'A collection is private until its owner publishes it. Public pages are read-only, expose only visible items and return a real 404 for private, archived or missing lists. There is no public profile or cross-account catalogue.',
  },
  {
    icon: Image,
    title: 'Upload boundaries',
    description:
      'Uploaded images require their owner or an admin. The one exception is a file referenced by a visible item on a published, non-archived list. Unpublishing ends anonymous access at the server, but an image already served can stay in a browser or shared cache for up to 60 seconds, until that cache expires.',
  },
  {
    icon: Wand2,
    title: 'Image processing',
    description:
      'Background removal runs only through the self-hosted endpoint configured with IMAGE_REMOVAL_URL. If no endpoint is configured, originals stay unchanged. The service is optional and never replaced by a third-party default.',
  },
  {
    icon: Database,
    title: 'Data privacy',
    description:
      'No tracking pixels, advertising or data selling. Private collections are owner-scoped, published collections are opt-in, and the entire application is open source so these claims can be checked.',
  },
];

export default function SecurityPage() {
  return (
    <div className="flex flex-col">
      <section className="border-border border-b py-18 sm:py-24">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <Badge variant="secondary" className="mb-4">
              Security
            </Badge>
            <h1 className="text-foreground text-4xl leading-[1.02] tracking-[-0.04em] text-balance sm:text-5xl">
              Private by default. Public on purpose.
            </h1>
            <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
              The boundaries behind private collections, published lists, uploaded images and
              optional background removal.
            </p>
          </AnimatedSection>
        </div>
      </section>

      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid gap-4 md:grid-cols-2">
            {practices.map((p, i) => (
              <AnimatedSection key={p.title} variant="fade-up" delay={50 + (i % 4) * 40}>
                <div className="border-border bg-card flex h-full gap-3 rounded-lg border p-5">
                  <span className="bg-accent/10 text-accent flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
                    <p.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-foreground text-sm font-semibold">{p.title}</h2>
                    <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
                      {p.description}
                    </p>
                  </div>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      <section className="border-border border-t py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <AnimatedSection variant="fade-up">
            <h2 className="text-foreground text-2xl sm:text-3xl">Responsible disclosure</h2>
            <p className="text-muted-foreground mx-auto mt-3 max-w-lg text-sm leading-relaxed">
              If you discover a security vulnerability, report it through the GitHub repository. We
              take reports seriously and will respond as quickly as we can.
            </p>
          </AnimatedSection>
        </div>
      </section>
    </div>
  );
}
