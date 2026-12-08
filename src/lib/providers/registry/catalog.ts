/**
 * Provider Catalog — the product search providers DerList supports.
 *
 * SerpAPI is the catalogue source for product details, all sellers and price
 * history. Brave remains a lightweight web-search source and fallback.
 */

export interface CatalogEntry {
  id: string;
  name: string;
  category: 'search';
  description: string;
  website: string;
  /** Where to create an API key, or setup docs for self-hosted providers. */
  apiKeyUrl?: string;
  requiredConfig: { key: string; label: string; type: 'text' | 'password'; placeholder?: string }[];
  optionalConfig?: {
    key: string;
    label: string;
    type: 'text' | 'select' | 'password';
    options?: string[];
    placeholder?: string;
  }[];
  free?: boolean;
  freeTier?: string;
  /** DerList's recommended provider for this category. */
  recommended?: boolean;
  /** Short, copyable setup guidance shown when configuring the provider. */
  setupHint?: string;
}

export const SEARCH_PROVIDERS: CatalogEntry[] = [
  {
    id: 'serpapi',
    name: 'SerpAPI',
    category: 'search',
    description:
      'Google Shopping product data, gallery images, every seller, and price history. Used by Product Lookup.',
    website: 'https://serpapi.com',
    apiKeyUrl: 'https://serpapi.com/manage-api-key',
    requiredConfig: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'Your SerpAPI key' },
    ],
    optionalConfig: [
      {
        key: 'engine',
        label: 'Search Engine',
        type: 'select',
        options: ['google_shopping'],
      },
      { key: 'country', label: 'Country', type: 'text', placeholder: 'us' },
      { key: 'location', label: 'Location', type: 'text', placeholder: 'Ohio, United States' },
      { key: 'language', label: 'Language', type: 'text', placeholder: 'en' },
    ],
    recommended: true,
    setupHint:
      'Create a SerpAPI key, then add it here. Product Lookup uses Google Shopping for catalogue matches and the Google Product API for all sellers and price history.',
  },
  {
    id: 'brave',
    name: 'Brave Search',
    category: 'search',
    description:
      'Optional web-search source and fallback when SearchOS is unavailable. Suggestions appear as you type.',
    website: 'https://brave.com/search/api',
    apiKeyUrl: 'https://api.search.brave.com/app/keys',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'BSA...' }],
    optionalConfig: [
      { key: 'maxResults', label: 'Max Results (1–20)', type: 'text', placeholder: '8' },
      { key: 'country', label: 'Country', type: 'text', placeholder: 'US' },
      { key: 'searchLang', label: 'Search Language', type: 'text', placeholder: 'en' },
      {
        key: 'safesearch',
        label: 'Safe Search',
        type: 'select',
        options: ['strict', 'moderate', 'off'],
      },
      { key: 'adminKey', label: 'Admin API Key (usage reporting)', type: 'password' },
    ],
    free: true,
    freeTier: '2,000 queries/month free',
  },
];

export const ALL_PROVIDERS = [...SEARCH_PROVIDERS];

/** Get catalog entry by ID. */
export function getCatalogEntry(id: string): CatalogEntry | undefined {
  return ALL_PROVIDERS.find((provider) => provider.id === id);
}
