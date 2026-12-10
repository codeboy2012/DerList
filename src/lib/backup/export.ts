/**
 * Map stored wishlist items to the stable CSV column order.
 */

import { serializeCsv, type CsvColumn } from './csv';

export interface CsvExportItem {
  title: string;
  description: string | null;
  url: string | null;
  image: string | null;
  brand: string | null;
  model: string | null;
  condition: string | null;
  availability: string | null;
  retailer: string | null;
  currentPrice: { toFixed(digits: number): string } | null;
  targetPrice: { toFixed(digits: number): string } | null;
  originalPrice: { toFixed(digits: number): string } | null;
  dealInfo: string | null;
  currency: string;
  priority: string;
  starPriority: number;
  quantity: number;
  decision: string;
  purchased: boolean;
  purchasePrice: { toFixed(digits: number): string } | null;
  purchaseRetailer: string | null;
  purchasedAt: Date | null;
  returnBy: Date | null;
  warrantyUntil: Date | null;
  category: string | null;
  notes: string | null;
  productId: string | null;
  archived: boolean;
  position: number;
  wishlist: { title: string };
}

function money(value: { toFixed(digits: number): string } | null): string {
  return value ? value.toFixed(2) : '';
}

function date(value: Date | null): string {
  return value ? value.toISOString() : '';
}

export function itemsToCsv(items: ReadonlyArray<CsvExportItem>): string {
  return serializeCsv(
    items.map((item) => {
      const row: Partial<Record<CsvColumn, unknown>> = {
        collection: item.wishlist.title,
        title: item.title,
        description: item.description,
        url: item.url,
        image: item.image,
        brand: item.brand,
        model: item.model,
        condition: item.condition,
        retailer: item.retailer,
        currentPrice: money(item.currentPrice),
        targetPrice: money(item.targetPrice),
        originalPrice: money(item.originalPrice),
        dealInfo: item.dealInfo,
        availability: item.availability,
        currency: item.currency,
        priority: item.priority,
        starPriority: item.starPriority,
        quantity: item.quantity,
        decision: item.decision,
        purchased: item.purchased,
        purchasePrice: money(item.purchasePrice),
        purchaseRetailer: item.purchaseRetailer,
        purchasedAt: date(item.purchasedAt),
        returnBy: date(item.returnBy),
        warrantyUntil: date(item.warrantyUntil),
        category: item.category,
        notes: item.notes,
        productId: item.productId,
        archived: item.archived,
        position: item.position,
      };
      return row;
    })
  );
}
