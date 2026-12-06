/**
 * Live model catalogue for the assistant picker.
 *
 * Model ids drift: Google retired gemini-4-argon for new keys while older keys
 * still list it, and the hardcoded OpenAI tiers were fiction. The picker asks
 * each configured provider for its current chat models, falls back to the
 * curated examples when a provider cannot be reached, and caches the result.
 *
 * DerList's own hosted provider is deliberately excluded: the picker lists
 * only providers and models the user configured.
 */

import { ProviderRepository, type ProviderConfig } from '@/lib/repositories';
import { filterGloballyEnabledConfigs } from './global-policy';
import { getProviderDefaultModel, getProviderModelExamples } from './models';

export interface AssistantModelGroup {
  providerConfigId: string;
  providerId: string;
  providerName: string;
  defaultModel: string;
  models: string[];
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
const cache = new Map<string, { cachedAt: number; groups: AssistantModelGroup[] }>();

/** Names that are not general chat models worth offering in the picker. */
const NON_CHAT_MODEL =
  /embed|whisper|tts|audio|image|dall-e|moderation|realtime|transcri|live-|sora|lyria|robotics|computer-use|deep-research|antigravity|guard|rerank/i;

/** Models the provider still lists but refuses for new keys. */
const RETIRED_MODELS = new Set(['gemini-4-argon']);

const OPENAI_COMPATIBLE_BASE_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  xai: 'https://api.x.ai/v1',
  mistral: 'https://api.mistral.ai/v1',
  deepseek: 'https://api.deepseek.com',
  groq: 'https://api.groq.com/openai/v1',
  cerebras: 'https://api.cerebras.ai/v1',
  together: 'https://api.together.xyz/v1',
  fireworks: 'https://api.fireworks.ai/inference/v1',
  perplexity: 'https://api.perplexity.ai',
  ollama: 'http://localhost:11434/v1',
  vllm: 'http://localhost:8000/v1',
  sglang: 'http://localhost:30000/v1',
  llamacpp: 'http://127.0.0.1:9931/v1',
  localai: 'http://localhost:8080/v1',
  litellm: 'http://localhost:4000/v1',
  jan: 'http://127.0.0.1:1337/v1',
  llamafile: 'http://localhost:8080/v1',
  xinference: 'http://127.0.0.1:9997/v1',
  lmstudio: 'http://localhost:1234/v1',
};

function timeoutSignal(): AbortSignal {
  return AbortSignal.timeout(FETCH_TIMEOUT_MS);
}

function modelsEndpoint(config: ProviderConfig): string | null {
  if (config.providerId === 'azure-openai') {
    const base = String(config.config.baseUrl ?? '')
      .trim()
      .replace(/\/+$/, '');
    if (!base) return null;
    const endpoint = base.endsWith('/openai/v1') ? base : `${base}/openai/v1`;
    return `${endpoint}/models`;
  }

  const configured = typeof config.config.baseUrl === 'string' ? config.config.baseUrl.trim() : '';
  if (configured) {
    const base = configured.replace(/\/+$/, '').replace(/\/(chat\/completions|responses)$/, '');
    return `${base}/models`;
  }

  const base = OPENAI_COMPATIBLE_BASE_URLS[config.providerId];
  return base ? `${base.replace(/\/+$/, '')}/models` : null;
}

async function fetchOpenAICompatibleModels(config: ProviderConfig): Promise<string[]> {
  const endpoint = modelsEndpoint(config);
  const apiKey = typeof config.config.apiKey === 'string' ? config.config.apiKey : '';
  if (!endpoint) return [];

  const headers: Record<string, string> = {};
  if (apiKey) {
    if (config.providerId === 'azure-openai') headers['api-key'] = apiKey;
    else headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(endpoint, { headers, signal: timeoutSignal() });
  if (!response.ok) return [];

  const data = (await response.json()) as { data?: Array<{ id?: unknown }> };
  return (data.data ?? [])
    .map((model) => model.id)
    .filter((id): id is string => typeof id === 'string')
    .filter((id) => !NON_CHAT_MODEL.test(id));
}

async function fetchGeminiModels(config: ProviderConfig): Promise<string[]> {
  const apiKey = typeof config.config.apiKey === 'string' ? config.config.apiKey : '';
  if (!apiKey) return [];

  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
    { headers: { 'x-goog-api-key': apiKey }, signal: timeoutSignal() }
  );
  if (!response.ok) return [];

  const data = (await response.json()) as {
    models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
  };

  return (data.models ?? [])
    .filter((model) => {
      const name = model.name?.replace(/^models\//, '') ?? '';
      const methods = model.supportedGenerationMethods ?? [];
      return Boolean(name) && methods.includes('generateContent') && !NON_CHAT_MODEL.test(name);
    })
    .map((model) => model.name!.replace(/^models\//, ''));
}

async function fetchAnthropicModels(config: ProviderConfig): Promise<string[]> {
  const apiKey = typeof config.config.apiKey === 'string' ? config.config.apiKey : '';
  if (!apiKey) return [];

  const response = await fetch('https://api.anthropic.com/v1/models?limit=100', {
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    signal: timeoutSignal(),
  });
  if (!response.ok) return [];

  const data = (await response.json()) as { data?: Array<{ id?: unknown }> };
  return (data.data ?? [])
    .map((model) => model.id)
    .filter((id): id is string => typeof id === 'string');
}

async function fetchLiveModels(config: ProviderConfig): Promise<string[]> {
  switch (config.providerId) {
    case 'google':
      return fetchGeminiModels(config);
    case 'anthropic':
      return fetchAnthropicModels(config);
    case 'google-vertex':
    case 'google-vertex-derlist':
      // Vertex needs OAuth credentials, not an API key.
      return [];
    default:
      return fetchOpenAICompatibleModels(config);
  }
}

function uniqueModels(models: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const model of models) {
    const trimmed = model.trim();
    if (!trimmed || seen.has(trimmed) || RETIRED_MODELS.has(trimmed) || /derlist/i.test(trimmed))
      continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function pickDefaultModel(config: ProviderConfig, models: string[]): string {
  const configured = typeof config.config.model === 'string' ? config.config.model.trim() : '';
  if (configured && (models.length === 0 || models.includes(configured))) {
    return configured;
  }

  const curated = getProviderModelExamples(config.providerId);
  const preferred = curated.find((model) => models.length === 0 || models.includes(model));
  if (preferred) return preferred;

  const fallback = getProviderDefaultModel(config.providerId);
  if (fallback && (models.length === 0 || models.includes(fallback))) return fallback;

  return models[0] ?? fallback;
}

async function buildGroup(config: ProviderConfig): Promise<AssistantModelGroup | null> {
  if (config.providerId === 'google-vertex-derlist' || !config.enabled) return null;
  if (config.lastStatus === 'UNHEALTHY') return null;

  const hasCredential = Boolean(config.config.apiKey) || config.providerId === 'google-vertex';
  if (!hasCredential) return null;

  let live: string[] = [];
  try {
    live = await fetchLiveModels(config);
  } catch {
    // Offline provider or blocked network — curated fallback still works.
  }

  const models = uniqueModels([...getProviderModelExamples(config.providerId), ...live]);
  if (models.length === 0) return null;

  return {
    providerConfigId: config.id,
    providerId: config.providerId,
    providerName: config.name,
    defaultModel: pickDefaultModel(config, models),
    models,
  };
}

/**
 * Current chat models for every usable AI provider on the account.
 * Ordered by the account's provider priority.
 */
export async function listAssistantModels(userId: string): Promise<AssistantModelGroup[]> {
  const configs = await filterGloballyEnabledConfigs(
    await ProviderRepository.listByCategory(userId, 'AI')
  );
  const groups: AssistantModelGroup[] = [];

  for (const config of configs) {
    const cacheKey = `${config.id}:${config.updatedAt.getTime()}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      groups.push(...cached.groups);
      continue;
    }

    const group = await buildGroup(config);
    const resolved = group ? [group] : [];
    cache.set(cacheKey, { cachedAt: Date.now(), groups: resolved });
    groups.push(...resolved);
  }

  // Apply the retired-model filter again so a cached group (written before a
  // model was retired) can never surface it in the picker.
  return groups.map((group) => {
    const models = uniqueModels(group.models);
    return {
      ...group,
      models,
      defaultModel: models.includes(group.defaultModel)
        ? group.defaultModel
        : (models[0] ?? group.defaultModel),
    };
  });
}
