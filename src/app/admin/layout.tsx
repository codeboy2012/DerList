import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/auth';
import { siteConfig } from '@/lib/site-config';
import { Container } from '@/components/ui/Container';
import { AiLogsDropdown } from '@/components/ai/AiLogsDropdown';
import { AdminNav } from './AdminNav';

// All admin pages require database access — prevent static generation at build time
export const dynamic = 'force-dynamic';

interface AdminLayoutProps {
  children: ReactNode;
}

/**
 * Admin layout — wraps all /admin/* pages.
 *
 * Performs full server-side authorization check (requireAdmin).
 * The proxy only checks cookie presence; this layout confirms
 * the session is valid and the user has ADMIN or OWNER role.
 */
export default async function AdminLayout({ children }: AdminLayoutProps) {
  const user = await requireAdmin();

  return (
    <div className="flex min-h-svh flex-col">
      {/* Admin header */}
      <header className="border-border bg-background/80 sticky top-0 z-30 border-b backdrop-blur-md">
        <Container className="flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-foreground text-sm font-semibold">{siteConfig.name}</span>
            <span className="bg-accent/10 text-accent rounded-md px-2 py-0.5 text-[10px] font-medium tracking-wider uppercase">
              Admin
            </span>
          </div>
          <div className="flex items-center gap-3">
            <AiLogsDropdown />
            <span className="text-muted-foreground text-xs">{user.displayName}</span>
            <span className="bg-surface text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-medium">
              {user.role}
            </span>
          </div>
        </Container>
      </header>

      {/* Navigation + content */}
      <div className="flex flex-1 flex-col md:flex-row">
        <AdminNav />
        <main className="animate-page-enter flex-1 p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
