/**
 * Etsy URL Importer
 *
 * Etsy product pages have no dedicated parser, so the shared extraction
 * pipeline handles their JSON-LD and page metadata.
 */

import { createRetailerImporter } from './retailer';

export const EtsyImporter = createRetailerImporter({
  id: 'etsy',
  name: 'Etsy',
  retailer: 'Etsy',
  domains: ['etsy.com'],
});
