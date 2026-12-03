/**
 * Feature-aware model selection.
 *
 * Providers with several model lines get a task-appropriate default: stronger
 * models for chat and extraction, cheaper/faster ones for bulk cleanup. A model
 * stored on the provider configuration always wins, so users keep full manual
 * control.
 */

export type AIFeature =
  'aiChat' | 'aiAutoFill' | 'aiOrganizer' | 'duplicateDetection' | 'productSummaries';

type ModelTier = 'quality' | 'balanced' | 'speed';

/** How much model power each feature needs. */
const FEATURE_TIERS: Record<AIFeature, ModelTier> = {
  aiChat: 'quality',
  aiAutoFill: 'quality',
  aiOrganizer: 'speed',
  duplicateDetection: 'speed',
  productSummaries: 'balanced',
};

const GOOGLE_MODELS: Partial<Record<ModelTier, string>> = {
  quality: 'gemini-4-argon',
  balanced: 'gemini-4-carbon',
  speed: 'gemini-4-hydrogen',
};

/** Model lines for providers that offer more than one tier. */
const PROVIDER_MODEL_TIERS: Record<string, Partial<Record<ModelTier, string>>> = {
  openai: {
    quality: 'gpt-6.2-astra',
    balanced: 'gpt-6.2-sol',
    speed: 'gpt-6-luna',
  },
  anthropic: {
    quality: 'claude-opus-5-5',
    balanced: 'claude-sonnet-5-5',
    speed: 'claude-haiku-5-5',
  },
  google: GOOGLE_MODELS,
  'google-vertex': GOOGLE_MODELS,
  'google-vertex-derlist': GOOGLE_MODELS,
};

/** Default model per provider when the user has not chosen one. */
export const DEFAULT_CHAT_MODELS: Record<string, string> = {
  openrouter: 'openrouter/free',
  openai: 'gpt-6.2-sol',
  anthropic: 'claude-sonnet-5-5',
  google: 'gemini-4-hydrogen',
  'google-vertex': 'gemini-4-hydrogen',
  'google-vertex-derlist': 'gemini-4-hydrogen',
  xai: 'grok-4.7',
  mistral: 'mistral-large-4',
  deepseek: 'deepseek-flash',
  groq: 'openai/gpt-oss-120b',
  cerebras: 'gpt-oss-120b',
  together: 'deepseek-ai/DeepSeek-V4.1-Flash',
  fireworks: 'accounts/fireworks/models/gpt-oss-120b',
  perplexity: 'sonar-pro',
  'azure-openai': 'gpt-6.2-sol',
  ollama: 'gpt-oss:20b',
  vllm: 'local-model',
  sglang: 'local-model',
  llamacpp: 'local-model',
  localai: 'local-model',
  litellm: 'default',
  jan: 'local-model',
  llamafile: 'local-model',
  xinference: 'local-model',
  lmstudio: 'local-model',
};

/**
 * Hosted providers whose model field is optional, so the settings UI can offer
 * Automatic (task-aware) and Manual modes.
 */
const AUTO_MODEL_PROVIDER_IDS = new Set([
  'openrouter',
  'openai',
  'anthropic',
  'google',
  'google-vertex',
  'google-vertex-derlist',
  'xai',
  'mistral',
  'deepseek',
  'groq',
  'cerebras',
  'together',
  'fireworks',
  'perplexity',
]);

export function getProviderDefaultModel(providerId: string): string {
  return DEFAULT_CHAT_MODELS[providerId] ?? '';
}

export function isAutoModelProvider(providerId: string): boolean {
  return AUTO_MODEL_PROVIDER_IDS.has(providerId);
}

/** The tier model for a feature, when the provider publishes several lines. */
export function resolveFeatureModel(providerId: string, feature: AIFeature): string | undefined {
  return PROVIDER_MODEL_TIERS[providerId]?.[FEATURE_TIERS[feature]];
}

/**
 * Resolve the model a provider should use.
 *
 * Precedence: an explicit model from the provider configuration (manual
 * override) → the task-appropriate tier model → the provider default.
 */
export function resolveProviderModel(
  providerId: string,
  configuredModel: unknown,
  feature?: AIFeature
): string {
  const manual = typeof configuredModel === 'string' ? configuredModel.trim() : '';
  if (manual) return manual;

  const automatic = feature ? resolveFeatureModel(providerId, feature) : undefined;
  if (automatic) return automatic;

  return getProviderDefaultModel(providerId);
}

/** Human-readable summary of what Automatic mode does for a provider. */
export function describeAutoModel(providerId: string): string {
  if (providerId === 'openrouter') {
    return 'Uses openrouter/free, which routes to the best available free model.';
  }

  const tiers = PROVIDER_MODEL_TIERS[providerId];
  if (tiers?.quality && tiers.speed) {
    return `Best for each task: ${tiers.quality} for chat and research, ${tiers.speed} for quick cleanup.`;
  }

  const fallback = getProviderDefaultModel(providerId);
  return fallback ? `Uses ${fallback}.` : 'Uses the provider default.';
}

/** Manual-mode example models for a provider. */
export function getProviderModelExamples(providerId: string): string[] {
  const tiers = PROVIDER_MODEL_TIERS[providerId];
  const examples = tiers
    ? [tiers.quality, tiers.balanced, tiers.speed].filter((model): model is string =>
        Boolean(model)
      )
    : [];

  if (examples.length === 0) {
    const fallback = getProviderDefaultModel(providerId);
    if (fallback) examples.push(fallback);
  }

  return [...new Set(examples)];
}
