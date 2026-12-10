/**
 * Target URL Importer
 *
 * Uses the shared retailer factory. Target is also marked as a JavaScript
 * rendered site, so the pipeline can fall back to a browser read when the plain
 * page fetch has no product data.
 */

import { createRetailerImporter } from './retailer';

export const TargetImporter = createRetailerImporter({
  id: 'target',
  name: 'Target',
  retailer: 'Target',
  domains: ['target.com'],
});
