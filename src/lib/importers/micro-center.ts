/**
 * Micro Center URL Importer
 *
 * Uses the shared retailer factory and the existing Micro Center parser.
 */

import { createRetailerImporter } from './retailer';

export const MicroCenterImporter = createRetailerImporter({
  id: 'micro-center',
  name: 'Micro Center',
  retailer: 'Micro Center',
  domains: ['microcenter.com'],
});
