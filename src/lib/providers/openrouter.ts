/**
 * OpenRouter AI Provider
 *
 * Model selection:
 * - If user specifies a model → use it.
 * - If blank/null → 'openrouter/free' (Free Models Router, no credits needed).
 * - On failure (model error or 402 billing) → retry free fallback models.
 *
 * A user with zero credits can always use free models without errors.
 */

import type { AIOptions, AIProvider, AIResponse, Message } from './types';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

/** Default model for users who leave the field blank — requires NO credits */
const FREE_ROUTER = 'openrouter/free';

const DEFAULT_MAX_TOKENS = 1024;

/** Fallback free models if the primary fails */
const FREE_FALLBACKS = [
  'openrouter/free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'recursive/flint-v1.0:free',
];

/** Errors where we should retry with a different model */
function isRetryableModelError(status: number, body: string): boolean {
  if (status === 404) return true;
  const lower = body.toLowerCase();
  return (
    lower.includes('no models provided') ||
    lower.includes('model_not_found') ||
    lower.includes('model not found') ||
    lower.includes('unavailable') ||
    lower.includes('provider unavailable') ||
    lower.includes('does not exist') ||
    (status === 400 && lower.includes('model'))
  );
}

/** 402 billing error — retryable if we can switch to a free model */
function isBillingError(status: number, body: string): boolean {
  if (status !== 402) return false;
  const lower = body.toLowerCase();
  return lower.includes('credit') || lower.includes('billing') || lower.includes('insufficient');
}

interface OpenRouterConfig {
  apiKey: string;
  model?: string | null;
  baseUrl?: string;
  /** Override the retry list. Non-OpenRouter providers must pass an empty list. */
  fallbackModels?: string[];
  providerName?: string;
  apiKeyHeader?: string;
  apiKeyPrefix?: string;
  supportsTemperature?: boolean;
  maxTokensParameter?: 'max_tokens' | 'max_completion_tokens';
  organization?: string;
}

export class OpenRouterProvider implements AIProvider {
  readonly id = 'openrouter';
  readonly name = 'OpenRouter';

  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly fallbackModels: string[];
  private readonly providerName: string;
  private readonly apiKeyHeader: string;
  private readonly apiKeyPrefix: string;
  private readonly supportsTemperature: boolean;
  private readonly maxTokensParameter: 'max_tokens' | 'max_completion_tokens';
  private readonly organization?: string;

  constructor(config: OpenRouterConfig) {
    this.apiKey = config.apiKey;
    // Empty/null → FREE router (not 'auto' which may route to paid)
    this.model = config.model?.trim() || FREE_ROUTER;
    this.baseUrl = config.baseUrl ?? OPENROUTER_API_URL;
    this.fallbackModels = config.fallbackModels ?? FREE_FALLBACKS;
    this.providerName = config.providerName ?? 'OpenRouter';
    this.apiKeyHeader = config.apiKeyHeader ?? 'Authorization';
    this.apiKeyPrefix = config.apiKeyPrefix ?? 'Bearer ';
    this.supportsTemperature = config.supportsTemperature ?? true;
    this.maxTokensParameter = config.maxTokensParameter ?? 'max_tokens';
    this.organization = config.organization;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  async chat(messages: Message[], options?: AIOptions): Promise<AIResponse> {
    const requestedModel = options?.model ?? this.model;
    const maxTokens = options?.maxTokens ?? DEFAULT_MAX_TOKENS;
    const temperature = options?.temperature ?? 0.7;

    // Build retry list: requested model first, then free fallbacks
    const modelsToTry = [requestedModel];
    for (const fb of this.fallbackModels) {
      if (!modelsToTry.includes(fb)) modelsToTry.push(fb);
    }

    let lastError: Error | null = null;
    let attempt = 0;

    for (const model of modelsToTry) {
      if (options?.signal?.aborted) {
        throw new DOMException('Request aborted', 'AbortError');
      }

      attempt++;
      const isFallback = model !== requestedModel;

      if (process.env.NODE_ENV === 'development') {
        console.log(
          `[${this.providerName}] Attempt ${attempt} | Requested: ${requestedModel} | Sending: ${model} | Fallback: ${isFallback}`
        );
      }

      try {
        const result = await this.makeRequest(
          model,
          messages,
          maxTokens,
          temperature,
          options?.json,
          options?.signal,
          this.supportsTemperature,
          this.maxTokensParameter
        );

        if (process.env.NODE_ENV === 'development') {
          console.log(
            `[${this.providerName}] Success | Sent: ${model} | Actual: ${result.model} | Tokens: ${result.tokensUsed ?? '?'}`
          );
        }

        return isFallback ? { ...result, requestedModel, fallbackUsed: true } : result;
      } catch (error) {
        // Cancellation must not trigger the free-model fallback loop.
        if (options?.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) {
          throw error;
        }

        const msg = error instanceof Error ? error.message : String(error);
        const statusMatch = msg.match(/\((\d{3})\)/);
        const status = statusMatch ? parseInt(statusMatch[1]) : 0;

        // 402 billing error — retry with free models
        if (isBillingError(status, msg)) {
          if (process.env.NODE_ENV === 'development') {
            console.log(`[${this.providerName}] 402 billing error on model: ${model} — retrying`);
          }
          lastError = error instanceof Error ? error : new Error(msg);
          continue; // Try next (free) model
        }

        // Model-specific errors — retry next model
        if (isRetryableModelError(status, msg)) {
          lastError = error instanceof Error ? error : new Error(msg);
          continue;
        }

        // Auth errors (401/403) — don't retry, key is bad
        if (status === 401 || status === 403) {
          throw error;
        }

        // Rate limit (429) — throw for higher-level failover
        if (status === 429) {
          throw error;
        }

        // Unknown error — store and try next
        lastError = error instanceof Error ? error : new Error(msg);
        continue;
      }
    }

    // All models failed
    throw lastError ?? new Error(`All ${this.providerName} models unavailable`);
  }

  private async makeRequest(
    model: string,
    messages: Message[],
    maxTokens: number,
    temperature: number,
    json?: boolean,
    signal?: AbortSignal,
    supportsTemperature = true,
    maxTokensParameter: 'max_tokens' | 'max_completion_tokens' = 'max_tokens'
  ): Promise<AIResponse> {
    const body: Record<string, unknown> = {
      model,
      messages,
      [maxTokensParameter]: maxTokens,
    };

    // GPT-6.2 and other current reasoning models reject sampling parameters.
    if (supportsTemperature) {
      body.temperature = temperature;
    }

    if (json) {
      body.response_format = { type: 'json_object' };
    }

    // Verify the model in the payload matches what we intend
    if (process.env.NODE_ENV === 'development') {
      const payload = JSON.parse(JSON.stringify(body));
      if (payload.model !== model) {
        console.error(`[OpenRouter] MISMATCH: intended ${model}, payload has ${payload.model}`);
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      [this.apiKeyHeader]: `${this.apiKeyPrefix}${this.apiKey}`,
    };

    if (this.organization) {
      headers['OpenAI-Organization'] = this.organization;
    }

    // Attribution headers are only meaningful for the OpenRouter gateway.
    if (this.baseUrl.includes('openrouter.ai')) {
      headers['HTTP-Referer'] = 'https://derlist.app';
      headers['X-Title'] = 'DerList';
    }

    const response = await fetch(this.baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`${this.providerName} API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const choice = data.choices?.[0];

    if (!choice?.message?.content) {
      throw new Error('OpenRouter returned empty response');
    }

    return {
      content: choice.message.content,
      model: data.model ?? model,
      tokensUsed: data.usage?.total_tokens,
      finishReason: choice.finish_reason,
    };
  }
}

/**
 * Create an OpenRouter provider from a config object.
 * Returns null if config is missing required fields.
 */
export function createOpenRouterProvider(
  config: Record<string, unknown>
): OpenRouterProvider | null {
  const apiKey = config.apiKey as string | undefined;
  if (!apiKey) return null;

  return new OpenRouterProvider({
    apiKey,
    model: (config.model as string) || null,
    baseUrl: (config.baseUrl as string) ?? undefined,
    fallbackModels: Array.isArray(config.fallbackModels)
      ? (config.fallbackModels as string[])
      : undefined,
    providerName: (config.providerName as string) || undefined,
    apiKeyHeader: (config.apiKeyHeader as string) || undefined,
    apiKeyPrefix: (config.apiKeyPrefix as string) ?? undefined,
    supportsTemperature:
      typeof config.supportsTemperature === 'boolean' ? config.supportsTemperature : undefined,
    maxTokensParameter:
      config.maxTokensParameter === 'max_completion_tokens' ? 'max_completion_tokens' : undefined,
    organization: (config.organization as string) || undefined,
  });
}
