/**
 * IKEA URL Importer
 *
 * IKEA keeps every country inside ikea.com paths, with optional locale
 * prefixes. The domain check covers those paths and all subdomains.
 */

import { createRetailerImporter } from './retailer';

export const IkeaImporter = createRetailerImporter({
  id: 'ikea',
  name: 'IKEA',
  retailer: 'IKEA',
  domains: ['ikea.com'],
});
