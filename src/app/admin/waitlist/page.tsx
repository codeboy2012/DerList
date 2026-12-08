import type { Metadata } from 'next';
import Link from 'next/link';
import { Download, Mail, Search } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { firstSearchParam, type SearchParam } from '@/lib/search-params';
import { siteConfig } from '@/lib/site-config';
import { Button } from '@/components/ui/Button';
import { WaitlistTable } from './WaitlistTable';

export const metadata: Metadata = {
  title: `Waitlist — ${siteConfig.name} Admin`,
};

const PAGE_SIZE = 20;

interface PageProps {
  searchParams: Promise<{ q?: SearchParam; page?: SearchParam; filter?: SearchParam }>;
}

export default async function AdminWaitlistPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const query = (firstSearchParam(params.q) ?? '').trim();
  const page = Math.max(1, parseInt(firstSearchParam(params.page) ?? '1', 10));
  const filter = firstSearchParam(params.filter) ?? 'all';

  // Build where clause
  const searchFilter = query
    ? {
        OR: [
          { name: { contains: query, mode: 'insensitive' as const } },
          { email: { contains: query, mode: 'insensitive' as const } },
          { interest: { contains: query, mode: 'insensitive' as const } },
        ],
      }
    : {};

  const statusFilter =
    filter === 'pending'
      ? { approvedAt: null }
      : filter === 'approved'
        ? { approvedAt: { not: null } }
        : {};

  const where = { ...searchFilter, ...statusFilter };

  const [entries, total] = await Promise.all([
    prisma.waitlist.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        interest: true,
        newsletter: true,
        createdAt: true,
        approvedAt: true,
      },
    }),
    prisma.waitlist.count({ where }),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Mail className="text-accent h-5 w-5" aria-hidden />
          <div>
            <h1 className="text-foreground text-xl font-semibold">Waitlist</h1>
            <p className="text-muted-foreground text-xs">{total} entries</p>
          </div>
        </div>
        <Button asChild size="sm" variant="secondary">
          <a href="/admin/waitlist/export" download>
            <Download className="h-3.5 w-3.5" aria-hidden />
            Export CSV
          </a>
        </Button>
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form action="/admin/waitlist" method="get" className="flex flex-1 gap-2">
          {filter !== 'all' && <input type="hidden" name="filter" value={filter} />}
          <div className="relative flex-1">
            <Search
              className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              name="q"
              type="search"
              defaultValue={query}
              placeholder="Search by name, email, or interest..."
              className="border-border bg-surface text-foreground placeholder:text-muted focus-visible:ring-ring focus-visible:ring-offset-background flex h-10 w-full rounded-lg border py-2 pr-3 pl-9 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              aria-label="Search waitlist"
            />
          </div>
          <Button type="submit" variant="secondary" size="md">
            Search
          </Button>
        </form>

        {/* Filter tabs */}
        <div className="border-border bg-surface flex gap-1 rounded-lg border p-1">
          <FilterLink href="/admin/waitlist" label="All" active={filter === 'all'} query={query} />
          <FilterLink
            href="/admin/waitlist?filter=pending"
            label="Pending"
            active={filter === 'pending'}
            query={query}
          />
          <FilterLink
            href="/admin/waitlist?filter=approved"
            label="Approved"
            active={filter === 'approved'}
            query={query}
          />
        </div>
      </div>

      {/* Table (client component for checkbox selection) */}
      <WaitlistTable entries={entries} query={query} />

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-xs">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Button asChild size="sm" variant="outline">
                <Link href={buildPageUrl(page - 1, query, filter)}>Previous</Link>
              </Button>
            )}
            {page < totalPages && (
              <Button asChild size="sm" variant="outline">
                <Link href={buildPageUrl(page + 1, query, filter)}>Next</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper components
// ─────────────────────────────────────────────────────────────────────────────

function FilterLink({
  href,
  label,
  active,
  query,
}: {
  href: string;
  label: string;
  active: boolean;
  query: string;
}) {
  const url = query
    ? `${href}${href.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}`
    : href;
  return (
    <Link
      href={url}
      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      {label}
    </Link>
  );
}

function buildPageUrl(page: number, query: string, filter: string): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  if (query) params.set('q', query);
  if (filter && filter !== 'all') params.set('filter', filter);
  return `/admin/waitlist?${params.toString()}`;
}
