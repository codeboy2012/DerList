'use client';

/**
 * Add Item Panel — product lookup, product URL, or manual entry.
 */
import type { ExistingImportItem } from '@/lib/products/lookup-types';
import { Card } from '@/components/ui/Card';
import { ImportTabs } from './ImportTabs';

interface AddItemPanelProps {
  wishlistId: string;
  wishlistTitle: string;
  existingItems: ExistingImportItem[];
}

export function AddItemPanel({ wishlistId, wishlistTitle, existingItems }: AddItemPanelProps) {
  return (
    <Card className="max-w-5xl overflow-hidden p-0">
      <div className="px-4 pt-5 pb-3 sm:px-6">
        <h2 className="text-lg font-medium">Add Products</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Find a product, paste its URL, or enter it manually. Every method ends in the same review
          step before anything is saved.
        </p>
      </div>
      <ImportTabs
        wishlistId={wishlistId}
        wishlistTitle={wishlistTitle}
        existingItems={existingItems}
      />
    </Card>
  );
}
