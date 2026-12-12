import { htmlToText } from '@/lib/html/text';
import type { ExtractionResult, RetailerParser } from '../engine/types';
import { extractNeweggCurrentPrice, NEWEGG_DOMAINS } from './newegg-price';

export const neweggParser: RetailerParser = {
  name: 'Newegg',
  domains: [...NEWEGG_DOMAINS],
  extract(html: string): ExtractionResult {
    const result: ExtractionResult = {
      title: null,
      description: null,
      price: null,
      currency: null,
      image: null,
      gallery: [],
      brand: null,
      sku: null,
      mpn: null,
      gtin: null,
      inStock: null,
      availability: null,
      confidence: 0,
      source: 'newegg-parser',
    };

    // Title
    const titleMatch = html.match(/class=["'][^"']*product-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i);
    if (titleMatch) result.title = htmlToText(titleMatch[1]);

    // Price — use the main product price before older recommendations.
    const price = extractNeweggCurrentPrice(html);
    if (price !== null) {
      result.price = price;
      result.currency = 'USD';
    }

    // Image
    const imgMatch =
      html.match(/class=["'][^"']*product-view-img-original[^"']*["'][^>]*src=["']([^"']+)["']/i) ??
      html.match(/id=["']A2[^"']*["'][^>]*src=["']([^"']+)["']/i);
    if (imgMatch) result.image = imgMatch[1];

    // Brand — prefer the product-view link; a page-level link may say "Visit SAMSUNG".
    const brandMatch =
      html.match(
        /class=["'][^"']*product-view-brand[^"']*["'][\s\S]{0,800}?<a[^>]*title=["']([^"']+)["']/i
      ) ??
      html.match(/href=["'][^"']*\/BrandStore\/[^"']*["'][^>]*title=["']([^"']+)["']/i) ??
      html.match(/Brand<\/td>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>/i);
    if (brandMatch) result.brand = htmlToText(brandMatch[1]).replace(/^visit\s+/i, '');

    // Item number (SKU). Require the # so CSS text such as "item:after" cannot match.
    const itemMatch =
      html.match(/Item\s*#\s*:\s*(?:&nbsp;)?\s*<em[^>]*>([^<]+)<\/em>/i) ??
      html.match(/Item\s*#\s*:\s*(?:&nbsp;)?\s*([A-Z0-9-]+)/i);
    if (itemMatch) result.sku = itemMatch[1].trim();

    // Stock — the embedded product JSON carries the selected item's state.
    const stockMatch = result.sku
      ? html.match(
          new RegExp(
            `"Item"\\s*:\\s*"${escapeRegExp(result.sku)}"[\\s\\S]{0,4000}?"Instock"\\s*:\\s*(true|false)`,
            'i'
          )
        )
      : null;
    if (stockMatch) {
      result.inStock = stockMatch[1].toLowerCase() === 'true';
      result.availability = result.inStock ? 'InStock' : 'OutOfStock';
    }

    let conf = 0;
    if (result.title) conf += 25;
    if (result.price) conf += 35;
    if (result.image) conf += 20;
    if (result.brand) conf += 10;
    if (result.inStock !== null) conf += 5;
    result.confidence = conf;
    return result;
  },
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
