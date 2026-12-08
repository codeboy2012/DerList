/**
 * Provider Layer
 *
 * External product lookup integrations. DerList keeps only the shopping
 * search providers needed by Product Lookup.
 */

// Types
export type { SearchProvider, SearchOptions, SearchResult } from './types';

// Implementations
export { SerpApiProvider, createSerpApiProvider } from './serpapi';
export { BraveSearchProvider, createBraveSearchProvider } from './search/brave';

// Manager
export { ProviderManager, getProviderManager } from './manager';
