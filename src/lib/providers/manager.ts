/**
 * Provider Manager
 *
 * Resolves provider instances from user configuration.
 * Handles failover: if the primary provider fails, tries the next by priority.
 * Does NOT contain business logic — just provider resolution.
 */

import { withAiLogging } from '@/lib/ai/instrument-provider';
import { ProviderRepository, type ProviderConfig } from '@/lib/repositories';
import { createAnthropicProvider } from './anthropic';
import { filterGloballyEnabledConfigs, isProviderGloballyEnabled } from './global-policy';
import { createGoogleGeminiProvider } from './google-gemini';
import { createGoogleVertexProvider } from './google-vertex';
import { createGoogleVertexDerListProvider } from './google-vertex-derlist';
import { createKeepaProvider } from './keepa';
import { getProviderDefaultModel, resolveProviderModel, type AIFeature } from './models';
import { createOpenRouterProvider } from './openrouter';
import { createBraveSearchProvider } from './search/brave';
import { createSerpApiProvider } from './serpapi';
import type { AIProvider, PriceProvider, SearchProvider } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Provider Factory
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create a provider instance from a stored configuration.
 */
function createProviderFromConfig(
  config: ProviderConfig
): AIProvider | SearchProvider | PriceProvider | null {
  switch (config.providerId) {
    // ── AI Providers ──

    case 'openrouter':
      return createOpenRouterProvider({
        ...config.config,
        baseUrl: normalizeChatCompletionsUrl(
          (config.config.baseUrl as string) || 'https://openrouter.ai/api/v1'
        ),
      });

    case 'openai':
      // OpenAI is OpenAI-compatible — use the shared chat adapter with current defaults.
      return createOpenRouterProvider({
        apiKey: config.config.apiKey as string,
        model: getConfiguredModel(config.providerId, config.config),
        baseUrl: normalizeChatCompletionsUrl(
          (config.config.baseUrl as string) || 'https://api.openai.com/v1'
        ),
        fallbackModels: [],
        providerName: 'OpenAI',
        supportsTemperature: false,
        maxTokensParameter: 'max_completion_tokens',
        organization: (config.config.organization as string) || undefined,
      });

    case 'anthropic':
      return createAnthropicProvider(config.config);

    case 'google':
      return createGoogleGeminiProvider(config.config);

    case 'google-vertex':
      return createGoogleVertexProvider(config.config);

    case 'google-vertex-derlist':
      return createGoogleVertexDerListProvider(config.config);

    case 'xai':
    case 'mistral':
    case 'deepseek':
    case 'groq':
    case 'cerebras':
    case 'together':
    case 'fireworks':
    case 'perplexity':
      // These providers use OpenAI-compatible chat/completions API
      return createOpenRouterProvider({
        apiKey: config.config.apiKey as string,
        model: getConfiguredModel(config.providerId, config.config),
        baseUrl: normalizeChatCompletionsUrl(
          getOpenAICompatibleBaseUrl(config.providerId, config.config)
        ),
        fallbackModels: [],
        providerName: PROVIDER_LABELS[config.providerId] ?? 'AI provider',
      });

    case 'ollama':
    case 'vllm':
    case 'sglang':
    case 'llamacpp':
    case 'localai':
    case 'litellm':
    case 'jan':
    case 'llamafile':
    case 'xinference':
    case 'lmstudio':
      // Self-hosted providers — OpenAI-compatible with a custom base URL.
      // API keys are optional for most; LiteLLM requires a virtual/master key.
      return createOpenRouterProvider({
        apiKey: (config.config.apiKey as string) || 'not-needed',
        model: getConfiguredModel(config.providerId, config.config),
        baseUrl: normalizeChatCompletionsUrl(
          getSelfHostedProviderUrl(config.providerId, config.config)
        ),
        fallbackModels: [],
        providerName: PROVIDER_LABELS[config.providerId] ?? 'Self-hosted AI provider',
      });

    case 'azure-openai': {
      // Azure's v1 API is OpenAI-compatible and no longer needs a dated api-version.
      const baseUrl = ((config.config.baseUrl as string) || '').trim().replace(/\/+$/, '');
      const endpoint = baseUrl.endsWith('/openai/v1') ? baseUrl : `${baseUrl}/openai/v1`;

      return createOpenRouterProvider({
        apiKey: config.config.apiKey as string,
        model: getConfiguredModel(config.providerId, config.config),
        baseUrl: `${endpoint}/chat/completions`,
        apiKeyHeader: 'api-key',
        apiKeyPrefix: '',
        fallbackModels: [],
        providerName: 'Azure OpenAI',
        supportsTemperature: false,
        maxTokensParameter: 'max_completion_tokens',
      });
    }

    // ── Search Providers ──

    case 'serpapi':
      return createSerpApiProvider(config.config);

    case 'brave':
      return createBraveSearchProvider(config.config);

    // ── Price Providers ──

    case 'keepa':
      return createKeepaProvider(config.config);

    default:
      return null;
  }
}

const PROVIDER_LABELS: Record<string, string> = {
  xai: 'xAI',
  mistral: 'Mistral AI',
  deepseek: 'DeepSeek',
  groq: 'Groq',
  cerebras: 'Cerebras',
  together: 'Together AI',
  fireworks: 'Fireworks AI',
  perplexity: 'Perplexity',
  ollama: 'Ollama',
  vllm: 'vLLM',
  sglang: 'SGLang',
  llamacpp: 'llama.cpp',
  localai: 'LocalAI',
  litellm: 'LiteLLM',
  jan: 'Jan',
  llamafile: 'llamafile',
  xinference: 'Xinference',
  lmstudio: 'LM Studio',
};

/**
 * Accept either a base URL or a full chat-completions URL in provider settings.
 */
function normalizeChatCompletionsUrl(value: string): string {
  const url = value.trim().replace(/\/+$/, '');
  return /\/(chat\/completions|responses)$/.test(url) ? url : `${url}/chat/completions`;
}

function getConfiguredModel(providerId: string, config: Record<string, unknown>): string {
  const configured = config.model;
  if (typeof configured === 'string' && configured.trim()) return configured.trim();
  return getProviderDefaultModel(providerId);
}

/**
 * Get the base URL for OpenAI-compatible providers.
 */
function getOpenAICompatibleBaseUrl(providerId: string, config: Record<string, unknown>): string {
  // Allow custom base URL override
  if (config.baseUrl && typeof config.baseUrl === 'string') {
    return config.baseUrl;
  }

  const urls: Record<string, string> = {
    xai: 'https://api.x.ai/v1/chat/completions',
    mistral: 'https://api.mistral.ai/v1/chat/completions',
    deepseek: 'https://api.deepseek.com/chat/completions',
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    cerebras: 'https://api.cerebras.ai/v1/chat/completions',
    together: 'https://api.together.xyz/v1/chat/completions',
    fireworks: 'https://api.fireworks.ai/inference/v1/chat/completions',
    perplexity: 'https://api.perplexity.ai/chat/completions',
  };

  return urls[providerId] ?? 'https://api.openai.com/v1/chat/completions';
}

/**
 * Get the base URL for self-hosted inference providers.
 */
function getSelfHostedProviderUrl(providerId: string, config: Record<string, unknown>): string {
  if (config.baseUrl && typeof config.baseUrl === 'string') {
    return config.baseUrl;
  }

  const defaults: Record<string, string> = {
    ollama: 'http://localhost:11434/v1/chat/completions',
    vllm: 'http://localhost:8000/v1/chat/completions',
    sglang: 'http://localhost:30000/v1/chat/completions',
    llamacpp: 'http://127.0.0.1:9931/v1/chat/completions',
    localai: 'http://localhost:8080/v1/chat/completions',
    litellm: 'http://localhost:4000/v1/chat/completions',
    jan: 'http://127.0.0.1:1337/v1/chat/completions',
    llamafile: 'http://127.0.0.1:8080/v1/chat/completions',
    xinference: 'http://127.0.0.1:9997/v1/chat/completions',
    lmstudio: 'http://localhost:1234/v1/chat/completions',
  };

  return defaults[providerId] ?? 'http://localhost:11434/v1/chat/completions';
}

// ─────────────────────────────────────────────────────────────────────────────
// Provider Manager
// ─────────────────────────────────────────────────────────────────────────────

export interface AIProviderOptions {
  /** Feature the request is for, used to pick a task-appropriate model. */
  feature?: AIFeature;
}

/** Apply the resolved (manual → task tier → default) model to a stored config. */
function withResolvedModel(config: ProviderConfig, feature?: AIFeature): ProviderConfig {
  const model = resolveProviderModel(config.providerId, config.config.model, feature);
  if (!model) return config;
  return { ...config, config: { ...config.config, model } };
}

export class ProviderManager {
  /**
   * Get all available AI providers for a user, ordered by priority.
   */
  async getAIProviders(userId: string, options?: AIProviderOptions): Promise<AIProvider[]> {
    const configs = await filterGloballyEnabledConfigs(
      await ProviderRepository.listByCategory(userId, 'AI')
    );
    const providers: AIProvider[] = [];

    for (const config of configs) {
      // A provider that definitively failed its last test (invalid key, no
      // credits, missing model) is skipped until it is fixed and re-tested.
      // Transient failures (timeouts, rate limits) stay UNKNOWN and eligible.
      if (config.lastStatus === 'UNHEALTHY') continue;
      const provider = createProviderFromConfig(withResolvedModel(config, options?.feature));
      if (provider && 'chat' in provider && provider.isAvailable()) {
        providers.push(withAiLogging(provider as AIProvider, userId, options?.feature));
      }
    }

    return providers;
  }

  /**
   * Get the best available AI provider for a user.
   * Returns null if no AI provider is configured.
   */
  async getAIProvider(userId: string, options?: AIProviderOptions): Promise<AIProvider | null> {
    const providers = await this.getAIProviders(userId, options);
    return providers[0] ?? null;
  }

  /**
   * Instantiate a specific provider configuration by id.
   * Used by the settings "Test" action so it tests the selected provider
   * rather than whichever provider happens to be first.
   */
  async getProviderById(
    id: string,
    userId: string,
    options?: AIProviderOptions
  ): Promise<AIProvider | SearchProvider | PriceProvider | null> {
    const config = await ProviderRepository.findById(id, userId);
    if (!config) return null;
    if (!(await isProviderGloballyEnabled(config.providerId))) return null;

    const provider = createProviderFromConfig(withResolvedModel(config, options?.feature));
    if (provider && 'chat' in provider) {
      return withAiLogging(provider as AIProvider, userId, options?.feature);
    }
    return provider;
  }

  /**
   * Get all available search providers for a user, ordered by priority.
   */
  async getSearchProviders(userId: string): Promise<SearchProvider[]> {
    const configs = await filterGloballyEnabledConfigs(
      await ProviderRepository.listByCategory(userId, 'SHOPPING_SEARCH')
    );
    // Brave is the recommended shopping-search provider. Keep it first even
    // for older configurations that predate the default flag, while preserving
    // the stored order of every other provider.
    const ordered = [...configs].sort(
      (a, b) => Number(b.providerId === 'brave') - Number(a.providerId === 'brave')
    );
    const providers: SearchProvider[] = [];

    for (const config of ordered) {
      const provider = createProviderFromConfig(config);
      if (provider && 'search' in provider && provider.isAvailable()) {
        providers.push(provider as SearchProvider);
      }
    }

    return providers;
  }

  /**
   * Get the best available search provider for a user.
   */
  async getSearchProvider(userId: string): Promise<SearchProvider | null> {
    const providers = await this.getSearchProviders(userId);
    return providers[0] ?? null;
  }

  /**
   * Get all available price providers for a user, ordered by priority.
   */
  async getPriceProviders(userId: string): Promise<PriceProvider[]> {
    const configs = await filterGloballyEnabledConfigs(
      await ProviderRepository.listByCategory(userId, 'PRICE')
    );
    const providers: PriceProvider[] = [];

    for (const config of configs) {
      const provider = createProviderFromConfig(config);
      if (provider && 'getCurrentPrice' in provider && provider.isAvailable()) {
        providers.push(provider as PriceProvider);
      }
    }

    return providers;
  }

  /**
   * Get the best available price provider for a user.
   */
  async getPriceProvider(userId: string): Promise<PriceProvider | null> {
    const providers = await this.getPriceProviders(userId);
    return providers[0] ?? null;
  }

  /**
   * Execute an AI operation with automatic failover.
   * Tries each provider in priority order until one succeeds.
   */
  async withAIFailover<T>(
    userId: string,
    operation: (provider: AIProvider) => Promise<T>,
    options?: AIProviderOptions
  ): Promise<T> {
    const providers = await this.getAIProviders(userId, options);

    if (providers.length === 0) {
      const configured = await ProviderRepository.listByCategory(userId, 'AI');
      const available = await filterGloballyEnabledConfigs(configured);
      throw new Error(
        configured.length > 0 && available.length === 0
          ? 'Every configured AI provider is disabled by the instance administrator.'
          : configured.length > 0
            ? 'Every configured AI provider failed its last test. Fix or re-test one in Settings → Providers.'
            : 'No AI provider configured. Add one in Settings → Providers.'
      );
    }

    let lastError: Error | null = null;

    for (const provider of providers) {
      try {
        return await operation(provider);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        // Continue to next provider
      }
    }

    throw lastError ?? new Error('All AI providers failed.');
  }

  /**
   * Execute a search operation with automatic failover.
   */
  async withSearchFailover<T>(
    userId: string,
    operation: (provider: SearchProvider) => Promise<T>
  ): Promise<T> {
    const providers = await this.getSearchProviders(userId);

    if (providers.length === 0) {
      const configured = await ProviderRepository.listByCategory(userId, 'SHOPPING_SEARCH');
      const available = await filterGloballyEnabledConfigs(configured);
      throw new Error(
        configured.length > 0 && available.length === 0
          ? 'Every configured search provider is disabled by the instance administrator.'
          : 'No search provider configured. Add one in Settings → Providers.'
      );
    }

    let lastError: Error | null = null;

    for (const provider of providers) {
      try {
        return await operation(provider);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      }
    }

    throw lastError ?? new Error('All search providers failed.');
  }

  /**
   * Execute a price lookup with automatic failover.
   */
  async withPriceFailover<T>(
    userId: string,
    operation: (provider: PriceProvider) => Promise<T>
  ): Promise<T> {
    const providers = await this.getPriceProviders(userId);

    if (providers.length === 0) {
      const configured = await ProviderRepository.listByCategory(userId, 'PRICE');
      const available = await filterGloballyEnabledConfigs(configured);
      throw new Error(
        configured.length > 0 && available.length === 0
          ? 'Every configured price provider is disabled by the instance administrator.'
          : 'No price provider configured. Add one in Settings → Providers.'
      );
    }

    let lastError: Error | null = null;

    for (const provider of providers) {
      try {
        return await operation(provider);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      }
    }

    throw lastError ?? new Error('All price providers failed.');
  }

  /**
   * Check if a user has any AI provider configured.
   */
  async hasAI(userId: string): Promise<boolean> {
    const provider = await this.getAIProvider(userId);
    return provider !== null;
  }

  /**
   * Check if a user has any search provider configured.
   */
  async hasSearch(userId: string): Promise<boolean> {
    const provider = await this.getSearchProvider(userId);
    return provider !== null;
  }

  /**
   * Check if a user has any price provider configured.
   */
  async hasPrice(userId: string): Promise<boolean> {
    const provider = await this.getPriceProvider(userId);
    return provider !== null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Singleton
// ─────────────────────────────────────────────────────────────────────────────

let instance: ProviderManager | null = null;

/**
 * Get the ProviderManager singleton.
 */
export function getProviderManager(): ProviderManager {
  if (!instance) {
    instance = new ProviderManager();
  }
  return instance;
}
