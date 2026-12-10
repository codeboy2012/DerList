import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Gift, PackagePlus } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ShareTargetForm } from './ShareTargetForm';

export const metadata: Metadata = {
  title: `Save a shared product — ${siteConfig.name}`,
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ title?: string; text?: string; url?: string }>;
}

const firstUrl = (value: string): string => {
  const match = value.match(/https?:\/\/[^\s<>"']+/i);
  return match?.[0] ?? '';
};

export default async function ShareTargetPage({ searchParams }: PageProps) {
  const user = await requireUser();
  const params = await searchParams;

  const sharedTitle = (params.title ?? '').trim().slice(0, 200);
  const sharedText = (params.text ?? '').trim().slice(0, 4000);
  const sharedUrl = (params.url ?? '').trim().slice(0, 2048);

  const collections = await prisma.wishlist.findMany({
    where: { ownerId: user.id, archived: false },
    orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
    select: { id: true, title: true },
  });

  const detectedUrl = sharedUrl || firstUrl(sharedText);

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="border-border border-b">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/dashboard"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Back to DerList
          </Link>
          <span className="text-muted-foreground font-mono text-[10px] tracking-[0.14em] uppercase">
            Shared from your phone
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-start gap-3">
          <span className="bg-accent/10 text-accent flex h-11 w-11 shrink-0 items-center justify-center rounded-lg">
            <PackagePlus className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-foreground text-2xl font-semibold">Save a shared product</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Review the link, choose a collection, and save it to your list.
            </p>
          </div>
        </div>

        {collections.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Gift className="text-accent h-4 w-4" aria-hidden />
                Create a collection first
              </CardTitle>
              <CardDescription>
                Every product belongs to a collection. Make one, then share the product again.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild size="sm">
                <Link href="/wishlists/new">Create a collection</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ShareTargetForm
            collections={collections}
            sharedText={sharedText}
            initialTitle={sharedTitle}
            initialUrl={detectedUrl}
          />
        )}
      </main>
    </div>
  );
}
