import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
};

/**
 * 404. The root layout provides <html>/<body>; this file MUST NOT.
 */
export default function NotFound() {
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center gap-4 py-16 text-center">
      <p className="text-foreground text-7xl font-bold tracking-tight">404</p>
      <h1 className="text-foreground text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground max-w-md text-sm">
        The page you&apos;re looking for doesn&apos;t exist or has been moved. It may arrive in a
        future phase of the project.
      </p>
      <Button asChild className="mt-2">
        <Link href="/">Go back home</Link>
      </Button>
    </Container>
  );
}
