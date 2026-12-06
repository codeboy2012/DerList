/**
 * Provider Settings Service
 *
 * Business logic for managing provider configurations.
 * Handles CRUD, validation, and testing of provider configs.
 */

import type { ProviderCategory } from '@prisma/client';
import { ProviderManager } from '@/lib/providers';
import {
  assertProviderGloballyEnabled,
  isProviderGloballyEnabled,
  providerGloballyDisabledMessage,
} from '@/lib/providers/global-policy';
import type { AIResponse } from '@/lib/providers/types';
import {
  ProviderRepository,
  type ProviderConfig,
  type ProviderConfigCreateInput,
  type ProviderConfigUpdateInput,
} from '@/lib/repositories';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ProviderInfo {
  id: string;
  name: string;
  category: 'AI' | 'SHOPPING_SEARCH' | 'PRICE';
  description: string;
  requiredFields: {
    name: string;
    label: string;
    type: 'text' | 'password';
    placeholder?: string;
  }[];
  optionalFields?: { name: string; label: string; type: 'text' | 'select'; options?: string[] }[];
}

export interface ProviderEditState {
  id: string;
  providerId: string;
  name: string;
  category: string;
  hasApiKey: boolean;
  hasAdminKey: boolean;
}

/** PATCH semantics for provider settings; secrets left blank are preserved. */
export interface ProviderSettingsUpdateInput extends ProviderConfigUpdateInput {
  /** Explicitly remove the saved Brave Admin key without touching the Search key. */
  clearAdminKey?: boolean;
}

export interface TestResult {
  success: boolean;
  message: string;
  latency?: number;
  /** Health status stored for this provider by the test. */
  status: 'HEALTHY' | 'UNHEALTHY' | 'UNKNOWN';
  /** Sanitized, user-visible diagnostics for the test request. */
  logs?: string[];
}

const TEST_TIMEOUT_MS = 10_000;
/**
 * AI replies need more headroom than a plain HTTP check: free tiers queue
 * requests, models cold-start, and reasoning models think before answering.
 */
const AI_TEST_TIMEOUT_MS = 25_000;
const AI_TEST_PROMPT = 'Reply with exactly "OK".';

class ProviderTestTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`No reply within ${timeoutMs / 1000} seconds`);
    this.name = 'ProviderTestTimeoutError';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Available Providers (static registry)
// ─────────────────────────────────────────────────────────────────────────────

export const AVAILABLE_PROVIDERS: ProviderInfo[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter',
    category: 'AI',
    description:
      'Access to 300+ AI models including GPT-6, Claude 5.5, and Llama. Free tier available.',
    requiredFields: [
      { name: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk-or-...' },
    ],
    optionalFields: [
      {
        name: 'model',
        label: 'Default Model',
        type: 'select',
        options: [
          'openrouter/free',
          'nvidia/nemotron-3-ultra-550b-a55b:free',
          'google/gemma-4-31b-it:free',
          'openai/gpt-6.2-sol',
          'anthropic/claude-sonnet-5-5',
        ],
      },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    category: 'AI',
    description: 'GPT-6.2 Sol for chat and product identification.',
    requiredFields: [{ name: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk-...' }],
    optionalFields: [
      {
        name: 'model',
        label: 'Default Model',
        type: 'select',
        options: ['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6-luna'],
      },
    ],
  },
  {
    id: 'brave',
    name: 'Brave Search',
    category: 'SHOPPING_SEARCH',
    description:
      'Recommended. Web, images, answers, LLM context, local POIs, rich results, suggestions, and usage reporting.',
    requiredFields: [{ name: 'apiKey', label: 'API Key', type: 'password', placeholder: 'BSA...' }],
    optionalFields: [
      { name: 'maxResults', label: 'Max Results', type: 'text' },
      { name: 'enableImages', label: 'Enable Images', type: 'text' },
      { name: 'adminKey', label: 'Admin API Key (usage)', type: 'text' },
    ],
  },
  {
    id: 'serpapi',
    name: 'SerpAPI',
    category: 'SHOPPING_SEARCH',
    description: 'Google Shopping search for product discovery and price comparison.',
    requiredFields: [
      { name: 'apiKey', label: 'API Key', type: 'password', placeholder: 'Your SerpAPI key' },
    ],
    optionalFields: [
      {
        name: 'engine',
        label: 'Search Engine',
        type: 'select',
        options: ['google_shopping', 'walmart', 'ebay'],
      },
    ],
  },
  {
    id: 'keepa',
    name: 'Keepa',
    category: 'PRICE',
    description: 'Amazon price history and price drop alerts.',
    requiredFields: [
      { name: 'apiKey', label: 'API Key', type: 'password', placeholder: 'Your Keepa API key' },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

export class ProviderSettingsService {
  constructor(private readonly providers: ProviderManager) {}

  /**
   * Get all configured providers for a user.
   */
  async getUserProviders(userId: string): Promise<ProviderConfig[]> {
    return ProviderRepository.listAll(userId);
  }

  /**
   * Get configured providers for a specific category.
   */
  async getUserProvidersByCategory(
    userId: string,
    category: ProviderCategory
  ): Promise<ProviderConfig[]> {
    return ProviderRepository.listByCategory(userId, category);
  }

  /**
   * Get the list of all available providers (static data).
   */
  getAvailableProviders(category?: string): ProviderInfo[] {
    if (category) {
      return AVAILABLE_PROVIDERS.filter((p) => p.category === category);
    }
    return AVAILABLE_PROVIDERS;
  }

  /**
   * Add a new provider configuration.
   */
  async addProvider(input: ProviderConfigCreateInput): Promise<ProviderConfig> {
    // Validate that the provider ID is recognized in the catalog
    const { getCatalogEntry } = await import('@/lib/providers/registry/catalog');
    const catalogEntry = getCatalogEntry(input.providerId);
    if (!catalogEntry) {
      throw new Error(`Unknown provider: ${input.providerId}`);
    }

    await assertProviderGloballyEnabled(input.providerId);

    // Validate required fields from catalog
    for (const field of catalogEntry.requiredConfig) {
      if (!input.config[field.key]) {
        throw new Error(`${field.label} is required.`);
      }
    }

    // Brave is DerList's recommended shopping-search provider. Adding it makes
    // it the default so product lookup, SearchOS fallback, and the Brave API
    // console all use it without a second configuration step.
    const isBraveSearch = input.category === 'SHOPPING_SEARCH' && input.providerId === 'brave';
    if (isBraveSearch) {
      await ProviderRepository.clearDefault(input.userId, input.category);
    }

    return ProviderRepository.create({
      ...input,
      isDefault: isBraveSearch || input.isDefault === true,
    });
  }

  /**
   * Safe status for the edit dialog. Never returns API keys or other secrets.
   */
  async getProviderEditState(id: string, userId: string): Promise<ProviderEditState | null> {
    const config = await ProviderRepository.findById(id, userId);
    if (!config) return null;
    return {
      id: config.id,
      providerId: config.providerId,
      name: config.name,
      category: config.category,
      hasApiKey: Boolean(config.config.apiKey),
      hasAdminKey: Boolean(config.config.adminKey),
    };
  }

  /**
   * Update a provider configuration.
   *
   * Config updates are merged with the stored config. Blank secret fields are
   * ignored so an Admin-key edit cannot accidentally erase the Search key;
   * `clearAdminKey` is the explicit way to remove only the Admin key.
   */
  async updateProvider(
    id: string,
    userId: string,
    input: ProviderSettingsUpdateInput
  ): Promise<ProviderConfig> {
    const existing = await ProviderRepository.findById(id, userId);
    if (!existing) throw new Error('Provider not found.');
    await assertProviderGloballyEnabled(existing.providerId);

    let config = input.config;
    if (config) {
      const patch = { ...config };
      if (typeof patch.apiKey === 'string') {
        patch.apiKey = patch.apiKey.trim();
        if (!patch.apiKey) delete patch.apiKey;
      }
      if (typeof patch.adminKey === 'string') {
        patch.adminKey = patch.adminKey.trim();
        if (!patch.adminKey) delete patch.adminKey;
      }

      if (input.clearAdminKey && !patch.adminKey) patch.adminKey = '';
      config = { ...existing.config, ...patch };
    } else if (input.clearAdminKey) {
      config = { ...existing.config, adminKey: '' };
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { clearAdminKey: _clearAdminKey, ...update } = input;
    return ProviderRepository.update(id, userId, { ...update, config });
  }

  /**
   * Delete a provider configuration.
   */
  async deleteProvider(id: string, userId: string): Promise<void> {
    await ProviderRepository.delete(id, userId);
  }

  /**
   * Test a provider configuration by making a lightweight request.
   */
  async testProvider(id: string, userId: string): Promise<TestResult> {
    const config = await ProviderRepository.findById(id, userId);
    if (!config) {
      return {
        success: false,
        message: 'Provider not found.',
        status: 'UNKNOWN',
        logs: ['Provider configuration was not found for this account.'],
      };
    }

    if (!(await isProviderGloballyEnabled(config.providerId))) {
      return {
        success: false,
        message: providerGloballyDisabledMessage(config.providerId),
        status: 'UNKNOWN',
        logs: ['No request was sent because an administrator disabled this provider.'],
      };
    }

    const start = Date.now();
    const logs: string[] = [];
    const log = (line: string) => logs.push(truncateForLog(sanitizeDiagnostics(line)));

    log(`Provider: ${config.name} (${config.providerId})`);
    log(`Category: ${config.category}`);

    const timeoutMs = config.category === 'AI' ? AI_TEST_TIMEOUT_MS : TEST_TIMEOUT_MS;

    if (config.category === 'AI') {
      log(`Model: ${getConfiguredModel(config.config)}`);
      log(`Prompt: ${AI_TEST_PROMPT}`);
      log(`Reply timeout: ${timeoutMs / 1000}s`);
    }

    try {
      // Test the configuration the user selected, not the first provider.
      const provider = await this.providers.getProviderById(id, userId);
      if (!provider) {
        log('The provider could not be constructed from the saved configuration.');
        return {
          success: false,
          message: 'Could not instantiate this provider.',
          status: 'UNHEALTHY',
          logs,
        };
      }

      let replyDetails: string | null = null;

      switch (config.category) {
        case 'AI': {
          if (!('chat' in provider)) {
            log('This provider does not expose the AI chat interface.');
            return {
              success: false,
              message: 'Provider does not support AI chat.',
              status: 'UNHEALTHY',
              logs,
            };
          }

          const controller = new AbortController();
          let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

          try {
            const chatPromise = provider.chat([{ role: 'user', content: AI_TEST_PROMPT }], {
              // Reasoning models need headroom for thinking before the one-word reply.
              maxTokens: 1024,
              temperature: 0,
              signal: controller.signal,
            });

            const response = await new Promise<AIResponse>((resolve, reject) => {
              timeoutHandle = setTimeout(() => {
                controller.abort();
                reject(new ProviderTestTimeoutError(timeoutMs));
              }, timeoutMs);

              chatPromise.then(resolve, reject);
            });

            const content = response.content.trim();
            if (!content) {
              throw new Error('Provider returned an empty reply.');
            }

            const latency = Date.now() - start;
            log(`Reply received in ${formatDuration(latency)}.`);
            log(`Model used: ${response.model}`);
            if (response.fallbackUsed) log('A fallback model was used.');
            if (typeof response.tokensUsed === 'number') {
              log(`Tokens used: ${response.tokensUsed}`);
            }
            log(`Reply: ${content}`);

            await ProviderRepository.updateHealth(id, true);
            return {
              success: true,
              message: `Reply received in ${formatDuration(latency)}`,
              latency,
              status: 'HEALTHY',
              logs,
            };
          } finally {
            if (timeoutHandle) clearTimeout(timeoutHandle);
          }
        }
        case 'SHOPPING_SEARCH': {
          if (!('search' in provider)) {
            log('This provider does not expose the search interface.');
            return {
              success: false,
              message: 'Provider does not support search.',
              status: 'UNHEALTHY',
              logs,
            };
          }

          log('Sending a one-result test search...');
          const results = await provider.search('test', { maxResults: 1 });
          log(`Search returned ${results.length} result(s).`);
          replyDetails = `${results.length} result(s)`;
          break;
        }
        case 'PRICE': {
          // Price providers need a real ASIN to test — verify the config loads.
          if (!('getCurrentPrice' in provider) || !provider.isAvailable()) {
            log('The price provider is not available with the saved configuration.');
            return {
              success: false,
              message: 'Provider not available.',
              status: 'UNHEALTHY',
              logs,
            };
          }
          log('Provider configuration loaded and is available.');
          break;
        }
      }

      const latency = Date.now() - start;
      await ProviderRepository.updateHealth(id, true);

      if (replyDetails) log(`Result: ${replyDetails}`);
      log(`Completed in ${formatDuration(latency)}.`);
      return { success: true, message: 'Connected', latency, status: 'HEALTHY', logs };
    } catch (error) {
      const latency = Date.now() - start;
      const rawMessage = error instanceof Error ? error.message : 'Test failed.';
      const isTimeout = error instanceof ProviderTestTimeoutError;
      const message = isTimeout
        ? `No reply within ${timeoutMs / 1000} seconds — the provider timed out.`
        : classifyProviderError(rawMessage, timeoutMs);

      if (isTimeout) {
        log('The provider did not reply before the timeout; the request was aborted.');
      } else {
        log(`Error: ${rawMessage}`);
      }
      log(`Elapsed: ${formatDuration(latency)}.`);

      // Only definitive failures (bad key, no credits, unknown model) keep a
      // provider out of rotation. Timeouts, rate limits and outages are
      // transient: they stay UNKNOWN so the next request can retry it.
      const failureStatus = isTransientProviderFailure(rawMessage, isTimeout)
        ? ('UNKNOWN' as const)
        : ('UNHEALTHY' as const);
      await ProviderRepository.updateHealth(id, false, message, failureStatus);
      console.warn(`[provider-test] ${config.providerId} failed: ${message}`);

      return { success: false, message, latency, status: failureStatus, logs };
    }
  }

  /**
   * Get a summary of provider status for the user.
   */
  async getProviderSummary(userId: string) {
    const configs = await ProviderRepository.listAll(userId);

    const hasAI = configs.some((c) => c.category === 'AI' && c.enabled);
    const hasSearch = configs.some((c) => c.category === 'SHOPPING_SEARCH' && c.enabled);
    const hasPrice = configs.some((c) => c.category === 'PRICE' && c.enabled);

    return {
      totalConfigured: configs.length,
      hasAI,
      hasSearch,
      hasPrice,
      configs: configs.map((c) => ({
        id: c.id,
        providerId: c.providerId,
        name: c.name,
        category: c.category,
        enabled: c.enabled,
        priority: c.priority,
        isDefault: c.isDefault,
      })),
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Test Diagnostics
// ─────────────────────────────────────────────────────────────────────────────

function getConfiguredModel(config: Record<string, unknown>): string {
  const model = config.model;
  return typeof model === 'string' && model.trim() ? model.trim() : 'automatic/default';
}

function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)}s`;
}

function truncateForLog(value: string, maxLength = 1500): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
}

/** Remove credentials before a provider error is shown or written to logs. */
function sanitizeDiagnostics(value: string): string {
  return value
    .replace(/\b(?:sk-or-|sk-ant-|sk-|gsk_|xai-)[A-Za-z0-9_-]{6,}/gi, '[redacted-key]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted-key]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/([?&](?:key|api_key|api-key|token)=)[^&\s"']+/gi, '$1[redacted]')
    .replace(
      /("?(?:api[_-]?key|apiKey|authorization|secret|token)"?\s*[:=]\s*)"?[^",}\s]+"?/gi,
      '$1[redacted]'
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Error Classification
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Translate raw provider error messages into user-friendly status messages.
 * Based on HTTP status codes and common error patterns.
 */
function classifyProviderError(rawMessage: string, timeoutMs = TEST_TIMEOUT_MS): string {
  const lower = rawMessage.toLowerCase();

  // Request timeout / cancellation
  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('no reply within') ||
    lower.includes('aborted')
  ) {
    return `No reply within ${timeoutMs / 1000} seconds`;
  }

  // Authentication errors (401, 403)
  if (
    lower.includes('(401)') ||
    lower.includes('(403)') ||
    lower.includes('unauthorized') ||
    lower.includes('forbidden') ||
    lower.includes('invalid api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('incorrect api key') ||
    lower.includes('authentication')
  ) {
    return 'Invalid API key';
  }

  // Billing / exhausted credits (often surfaced as a 429)
  if (
    lower.includes('insufficient_quota') ||
    lower.includes('credit_balance_exhausted') ||
    lower.includes('insufficient_balance') ||
    lower.includes('no credits') ||
    lower.includes('add credits')
  ) {
    return 'Out of credits';
  }

  // Rate limiting (429)
  if (
    lower.includes('(429)') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('too many requests')
  ) {
    return 'Rate limited';
  }

  // Network/connection errors
  if (
    lower.includes('fetch failed') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('network') ||
    lower.includes('dns') ||
    lower.includes('unable to connect') ||
    lower.includes('socket')
  ) {
    return 'Unable to contact provider';
  }

  // Key length error (from crypto, should no longer occur but handle gracefully)
  if (lower.includes('invalid key length') || lower.includes('key length')) {
    return 'Configuration error — please re-save your API key';
  }

  // Generic server errors
  if (lower.includes('(500)') || lower.includes('(502)') || lower.includes('(503)')) {
    return 'Provider service unavailable';
  }

  // Fallback: return the raw message truncated
  return rawMessage.length > 100 ? rawMessage.slice(0, 100) + '...' : rawMessage;
}

/**
 * True when a failure is temporary — a slow reply, rate limit or outage —
 * rather than a configuration problem the user must fix.
 */
function isTransientProviderFailure(rawMessage: string, isTimeout: boolean): boolean {
  if (isTimeout) return true;
  const lower = rawMessage.toLowerCase();

  // Running out of credits shows up as a 429 but needs billing, not a retry.
  if (
    lower.includes('insufficient_quota') ||
    lower.includes('credit_balance_exhausted') ||
    lower.includes('insufficient_balance') ||
    lower.includes('no credits') ||
    lower.includes('add credits')
  ) {
    return false;
  }

  return (
    lower.includes('(429)') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('(500)') ||
    lower.includes('(502)') ||
    lower.includes('(503)') ||
    lower.includes('(504)') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted') ||
    lower.includes('fetch failed') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('network') ||
    lower.includes('socket')
  );
}
