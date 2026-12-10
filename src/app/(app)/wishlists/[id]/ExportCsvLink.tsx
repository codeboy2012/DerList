import Link from 'next/link';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/**
 * Direct CSV download for one collection. Rendered beside the collection
 * header actions; the API enforces ownership.
 */
export function ExportCsvLink({ wishlistId }: { wishlistId: string }) {
  return (
    <Button asChild variant="secondary" size="sm">
      <Link href={`/api/wishlists/${wishlistId}/export/csv`} prefetch={false} download>
        <Download className="h-3.5 w-3.5" aria-hidden />
        Export CSV
      </Link>
    </Button>
  );
}
