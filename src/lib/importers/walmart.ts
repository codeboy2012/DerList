/**
 * Walmart URL Importer
 *
 * Uses the shared retailer factory. Walmart product pages are read through the
 * main extraction pipeline, which includes the Walmart price parser.
 */

import { createRetailerImporter } from './retailer';

export const WalmartImporter = createRetailerImporter({
  id: 'walmart',
  name: 'Walmart',
  retailer: 'Walmart',
  domains: ['walmart.com', 'walmart.ca'],
});
