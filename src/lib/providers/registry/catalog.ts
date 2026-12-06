/**
 * Provider Catalog — Static metadata for all supported providers.
 *
 * This is the single source of truth for what providers DerList supports.
 * Adding a new provider: add an entry here → it appears in Settings UI.
 */

import type { AICapabilities, ProviderCategoryType } from './types';

export interface CatalogEntry {
  id: string;
  name: string;
  category: ProviderCategoryType;
  description: string;
  website: string;
  /** Where to create an API key, or setup docs for self-hosted providers. */
  apiKeyUrl?: string;
  capabilities?: Partial<AICapabilities>;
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
  /** True for independent open-source software, not a hosted API. */
  openSource?: boolean;
  /** True when the software runs on the user's own machine (may be proprietary). */
  local?: boolean;
  /** Short, copyable setup guidance shown when configuring the provider. */
  setupHint?: string;
}

// ─── AI Providers (25) ───

export const AI_PROVIDERS: CatalogEntry[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter',
    category: 'ai',
    description: 'Access 300+ models through one OpenAI-compatible API. Free tier available.',
    website: 'https://openrouter.ai',
    apiKeyUrl: 'https://openrouter.ai/settings/keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk-or-...' },
    ],
    optionalConfig: [
      { key: 'model', label: 'Model', type: 'text', placeholder: 'openrouter/free' },
      {
        key: 'baseUrl',
        label: 'Base URL',
        type: 'text',
        placeholder: 'https://openrouter.ai/api/v1',
      },
    ],
    free: true,
    freeTier: 'Free models (no credits needed)',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    category: 'ai',
    description: 'GPT-6.2 Astra/Sol, GPT-6.1 Terra, and GPT-6 Luna.',
    website: 'https://platform.openai.com',
    apiKeyUrl: 'https://platform.openai.com/api-keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk-...' }],
    optionalConfig: [
      { key: 'model', label: 'Model', type: 'text', placeholder: 'gpt-6.2-sol' },
      { key: 'baseUrl', label: 'Base URL', type: 'text' },
      { key: 'organization', label: 'Org ID', type: 'text' },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    category: 'ai',
    description: 'Claude Fable 5.2, Opus 5.5, Sonnet 5.5 & Haiku 5.5.',
    website: 'https://anthropic.com',
    apiKeyUrl: 'https://console.anthropic.com/settings/keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk-ant-...' },
    ],
    optionalConfig: [
      { key: 'model', label: 'Model', type: 'text', placeholder: 'claude-sonnet-5-5' },
    ],
  },
  {
    id: 'google',
    name: 'Google Gemini',
    category: 'ai',
    description: 'Gemini 4 Carbon/Neon/Hydrogen multimodal via Google AI Studio.',
    website: 'https://ai.google.dev',
    apiKeyUrl: 'https://aistudio.google.com/app/apikey',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    optionalConfig: [
      { key: 'model', label: 'Model', type: 'text', placeholder: 'gemini-4-carbon' },
    ],
    free: true,
    freeTier: 'Free tier with rate limits',
  },
  {
    id: 'google-vertex',
    name: 'Google Vertex AI',
    category: 'ai',
    description: 'Google Cloud Vertex AI for Gemini 4 and other supported Google AI models.',
    website: 'https://cloud.google.com/vertex-ai',
    apiKeyUrl: 'https://console.cloud.google.com/apis/credentials',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [
      {
        key: 'projectId',
        label: 'Google Cloud Project ID',
        type: 'text',
        placeholder: 'my-project-id',
      },
      { key: 'region', label: 'Region', type: 'text', placeholder: 'us-central1' },
    ],
    optionalConfig: [
      { key: 'apiKey', label: 'API Key (if supported)', type: 'password', placeholder: 'AIza...' },
      {
        key: 'serviceAccountJson',
        label: 'Service Account JSON (alternative auth)',
        type: 'password',
        placeholder: '{"type":"service_account",...}',
      },
      { key: 'model', label: 'Model', type: 'text', placeholder: 'gemini-4-hydrogen' },
    ],
  },
  {
    id: 'google-vertex-derlist',
    name: 'Google Vertex AI – DerList',
    category: 'ai',
    description:
      'DerList Shopping AI powered by Google Vertex AI. Includes optimized shopping research system prompt.',
    website: 'https://cloud.google.com/vertex-ai',
    apiKeyUrl: 'https://console.cloud.google.com/apis/credentials',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [
      {
        key: 'projectId',
        label: 'Google Cloud Project ID',
        type: 'text',
        placeholder: 'my-project-id',
      },
      { key: 'region', label: 'Region', type: 'text', placeholder: 'us-central1' },
    ],
    optionalConfig: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'AIza...' },
      {
        key: 'serviceAccountJson',
        label: 'Service Account JSON',
        type: 'password',
        placeholder: '{"type":"service_account",...}',
      },
      { key: 'model', label: 'Model', type: 'text', placeholder: 'gemini-4-hydrogen' },
    ],
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    category: 'ai',
    description: 'Grok 4.7 with real-time reasoning and tool use.',
    website: 'https://x.ai',
    apiKeyUrl: 'https://console.x.ai/',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'xai-...' }],
    optionalConfig: [{ key: 'model', label: 'Model', type: 'text', placeholder: 'grok-4.7' }],
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    category: 'ai',
    description: 'Mistral Large 4 open-weight multimodal AI.',
    website: 'https://mistral.ai',
    apiKeyUrl: 'https://console.mistral.ai/api-keys/',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    optionalConfig: [
      { key: 'model', label: 'Model', type: 'text', placeholder: 'mistral-large-4' },
    ],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    category: 'ai',
    description: 'DeepSeek V4.1 Flash and V4 Pro code & reasoning.',
    website: 'https://deepseek.com',
    apiKeyUrl: 'https://platform.deepseek.com/api_keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    optionalConfig: [
      { key: 'model', label: 'Model', type: 'text', placeholder: 'deepseek-flash' },
      {
        key: 'baseUrl',
        label: 'Base URL',
        type: 'text',
        placeholder: 'https://api.deepseek.com/v1',
      },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    category: 'ai',
    description: 'Ultra-fast LPU inference.',
    website: 'https://groq.com',
    apiKeyUrl: 'https://console.groq.com/keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'gsk_...' }],
    optionalConfig: [
      { key: 'model', label: 'Model', type: 'text', placeholder: 'openai/gpt-oss-120b' },
    ],
    free: true,
    freeTier: 'Generous free tier',
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    category: 'ai',
    description: 'Fastest inference via wafer-scale.',
    website: 'https://cerebras.ai',
    apiKeyUrl: 'https://cloud.cerebras.ai/',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: false,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    optionalConfig: [{ key: 'model', label: 'Model', type: 'text', placeholder: 'gpt-oss-120b' }],
    free: true,
    freeTier: 'Free tier available',
  },
  {
    id: 'together',
    name: 'Together AI',
    category: 'ai',
    description: 'Fast open-source model inference.',
    website: 'https://together.ai',
    apiKeyUrl: 'https://api.together.ai/settings/api-keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    optionalConfig: [
      {
        key: 'model',
        label: 'Model',
        type: 'text',
        placeholder: 'deepseek-ai/DeepSeek-V4.1-Flash',
      },
    ],
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    category: 'ai',
    description: 'Fastest open-source inference.',
    website: 'https://fireworks.ai',
    apiKeyUrl: 'https://fireworks.ai/account/api-keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    optionalConfig: [
      {
        key: 'model',
        label: 'Model',
        type: 'text',
        placeholder: 'accounts/fireworks/models/gpt-oss-120b',
      },
    ],
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    category: 'ai',
    description: 'AI with real-time web search.',
    website: 'https://perplexity.ai',
    apiKeyUrl: 'https://www.perplexity.ai/settings/api',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: false,
      jsonMode: false,
      embeddings: false,
    },
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    optionalConfig: [{ key: 'model', label: 'Model', type: 'text', placeholder: 'sonar-pro' }],
  },
  {
    id: 'ollama',
    name: 'Ollama (Local)',
    category: 'ai',
    description: 'Open-source local server. Models run on the machine hosting DerList.',
    website: 'https://ollama.com',
    apiKeyUrl: 'https://docs.ollama.com/quickstart',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: false,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://localhost:11434/v1' },
      { key: 'model', label: 'Model', type: 'text', placeholder: 'gpt-oss:20b' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Run "ollama pull gpt-oss:20b", keep "ollama serve" running, and use the model tag here. The URL must be reachable from the machine hosting DerList.',
  },
  {
    id: 'vllm',
    name: 'vLLM',
    category: 'ai',
    description: 'High-throughput open-source OpenAI-compatible inference server.',
    website: 'https://docs.vllm.ai/',
    apiKeyUrl: 'https://docs.vllm.ai/en/latest/serving/openai_compatible_server.html',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [
      { key: 'model', label: 'Served model name', type: 'text', placeholder: 'my-model' },
    ],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://localhost:8000/v1' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Start vLLM with "vllm serve <model> --served-model-name my-model --port 8000", then use my-model here. API keys only protect part of vLLM, so keep it behind a trusted network or reverse proxy.',
  },
  {
    id: 'sglang',
    name: 'SGLang',
    category: 'ai',
    description: 'Open-source high-throughput serving engine with an OpenAI-compatible API.',
    website: 'https://docs.sglang.io/',
    apiKeyUrl: 'https://docs.sglang.ai/backend/openai_api_completions.html',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [
      { key: 'model', label: 'Served model name', type: 'text', placeholder: 'my-model' },
    ],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://localhost:30000/v1' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Start SGLang with "python -m sglang.launch_server --model-path <model> --served-model-name my-model --port 30000", then use my-model here.',
  },
  {
    id: 'llamacpp',
    name: 'llama.cpp (llama-server)',
    category: 'ai',
    description: 'Open-source single-model GGUF server with an OpenAI-compatible API.',
    website: 'https://github.com/ggml-org/llama.cpp/tree/master/tools/server',
    apiKeyUrl: 'https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [],
    optionalConfig: [
      {
        key: 'baseUrl',
        label: 'Base URL',
        type: 'text',
        placeholder: 'http://127.0.0.1:9931/v1',
      },
      { key: 'model', label: 'Model label (ignored)', type: 'text', placeholder: 'local-model' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Run "llama-server -m model.gguf --alias derlist --port 9931". The OpenAI model field is ignored by llama.cpp; --alias sets the advertised name.',
  },
  {
    id: 'localai',
    name: 'LocalAI',
    category: 'ai',
    description: 'Open-source, self-hosted OpenAI alternative with many local backends.',
    website: 'https://localai.io/',
    apiKeyUrl: 'https://localai.io/basics/getting_started/',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [
      { key: 'model', label: 'Installed model name', type: 'text', placeholder: 'qwen3-4b' },
    ],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://localhost:8080/v1' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Start LocalAI on port 8080, install a model, and use the model name from its YAML configuration. Set LOCALAI_API_KEY before exposing it beyond localhost.',
  },
  {
    id: 'litellm',
    name: 'LiteLLM Proxy',
    category: 'ai',
    description: 'Open-source gateway that gives many providers one OpenAI-compatible endpoint.',
    website: 'https://docs.litellm.ai/docs/simple_proxy',
    apiKeyUrl: 'https://docs.litellm.ai/docs/proxy/virtual_keys',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [
      {
        key: 'apiKey',
        label: 'Virtual key / master key',
        type: 'password',
        placeholder: 'sk-...',
      },
      { key: 'model', label: 'Model alias', type: 'text', placeholder: 'my-model' },
    ],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://localhost:4000/v1' },
    ],
    free: true,
    freeTier: 'Free gateway (upstream model costs may apply)',
    openSource: true,
    setupHint:
      'Run LiteLLM Proxy on port 4000 with a config.yaml. Use a virtual key as the API key and a model_name alias from that config as the model.',
  },
  {
    id: 'jan',
    name: 'Jan (Local)',
    category: 'ai',
    description: 'Open-source desktop app with a local OpenAI-compatible server.',
    website: 'https://jan.ai/docs/api-server',
    apiKeyUrl: 'https://jan.ai/docs/api-server',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: true,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [
      {
        key: 'model',
        label: 'Local model ID',
        type: 'text',
        placeholder: 'jan-v3-4b-base-instruct',
      },
    ],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://127.0.0.1:1337/v1' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Enable the Local API Server in Jan on 127.0.0.1:1337 and use the local model ID shown in Jan. The server must be reachable from the machine hosting DerList.',
  },
  {
    id: 'llamafile',
    name: 'llamafile',
    category: 'ai',
    description: 'Open-source single-file executable with an OpenAI-compatible server.',
    website: 'https://docs.mozilla.ai/llamafile/',
    apiKeyUrl: 'https://docs.mozilla.ai/llamafile/',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: false,
      jsonMode: true,
      embeddings: false,
    },
    requiredConfig: [],
    optionalConfig: [
      {
        key: 'baseUrl',
        label: 'Base URL',
        type: 'text',
        placeholder: 'http://127.0.0.1:8080/v1',
      },
      { key: 'model', label: 'Model label (ignored)', type: 'text', placeholder: 'local-model' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Run your .llamafile on port 8080. The loaded model is used; the OpenAI model field is only a label.',
  },
  {
    id: 'xinference',
    name: 'Xinference',
    category: 'ai',
    description: 'Advanced open-source model platform with a managed OpenAI-compatible API.',
    website: 'https://github.com/xorbitsai/inference',
    apiKeyUrl: 'https://inference.readthedocs.io/en/latest/getting_started/using_xinference.html',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [{ key: 'model', label: 'Model UID', type: 'text', placeholder: 'qwen3-8b' }],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://127.0.0.1:9997/v1' },
      { key: 'apiKey', label: 'API key (if enabled)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free (self-hosted)',
    openSource: true,
    setupHint:
      'Start xinference-local on 127.0.0.1:9997, launch a model, and use its model UID. Add an API key if your Xinference instance has authentication enabled.',
  },
  {
    id: 'lmstudio',
    name: 'LM Studio (Local)',
    category: 'ai',
    description: 'Proprietary local server. Free for personal/internal use, not open source.',
    website: 'https://lmstudio.ai',
    apiKeyUrl: 'https://lmstudio.ai/docs/app/api',
    capabilities: {
      chat: true,
      streaming: true,
      vision: false,
      functionCalling: false,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [],
    optionalConfig: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'http://localhost:1234/v1' },
      { key: 'model', label: 'Model', type: 'text' },
      { key: 'apiKey', label: 'API key (optional)', type: 'password' },
    ],
    free: true,
    freeTier: 'Free desktop app (proprietary)',
    local: true,
    setupHint:
      'In LM Studio, load a model and start the Local Server on port 1234. It must be reachable from the machine hosting DerList.',
  },
  {
    id: 'azure-openai',
    name: 'Azure OpenAI',
    category: 'ai',
    description: 'OpenAI models through Azure’s current v1 API.',
    website: 'https://azure.microsoft.com/en-us/products/ai-services/openai-service',
    apiKeyUrl: 'https://portal.azure.com/',
    capabilities: {
      chat: true,
      streaming: true,
      vision: true,
      functionCalling: true,
      jsonMode: true,
      embeddings: true,
    },
    requiredConfig: [
      { key: 'apiKey', label: 'API Key', type: 'password' },
      {
        key: 'baseUrl',
        label: 'Endpoint',
        type: 'text',
        placeholder: 'https://your-resource.openai.azure.com',
      },
      { key: 'model', label: 'Deployment', type: 'text', placeholder: 'your-deployment-name' },
    ],
  },
];

// ─── Product Search Providers (22) ───

export const SEARCH_PROVIDERS: CatalogEntry[] = [
  {
    id: 'brave',
    name: 'Brave Search',
    category: 'search',
    description:
      'Recommended search provider. Web, images, news, answers, LLM context, suggestions, spell check, local POIs, rich results, and usage reporting.',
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
      { key: 'enableImages', label: 'Enable Images', type: 'text', placeholder: 'true' },
      { key: 'enableNews', label: 'Enable News', type: 'text', placeholder: 'false' },
      {
        key: 'enableRichResults',
        label: 'Enable Rich Results',
        type: 'text',
        placeholder: 'false',
      },
      {
        key: 'enableLLMContext',
        label: 'Enable LLM Context',
        type: 'text',
        placeholder: 'false',
      },
      {
        key: 'answerModel',
        label: 'Answers Model',
        type: 'select',
        options: ['brave-pro', 'brave'],
      },
      {
        key: 'adminKey',
        label: 'Admin API Key (usage reporting)',
        type: 'password',
        placeholder: 'bsk_admin_...',
      },
    ],
    free: true,
    freeTier: '2,000 queries/month free',
    recommended: true,
    setupHint:
      'Brave is the recommended search provider. Create a Search API key, then add it here. An Admin API key is optional and only unlocks the Usage dashboard. Brave is selected automatically as the default shopping search provider.',
  },
  {
    id: 'serpapi',
    name: 'SerpAPI',
    category: 'search',
    description: 'Google Shopping search.',
    website: 'https://serpapi.com',
    apiKeyUrl: 'https://serpapi.com/manage-api-key',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'amazon-paapi',
    name: 'Amazon PA-API',
    category: 'search',
    description: 'Official Amazon Product API.',
    website: 'https://affiliate-program.amazon.com',
    requiredConfig: [
      { key: 'accessKey', label: 'Access Key', type: 'password' },
      { key: 'secretKey', label: 'Secret Key', type: 'password' },
      { key: 'partnerTag', label: 'Partner Tag', type: 'text' },
    ],
  },
  {
    id: 'walmart',
    name: 'Walmart',
    category: 'search',
    description: 'Walmart product catalog.',
    website: 'https://developer.walmart.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'bestbuy',
    name: 'Best Buy',
    category: 'search',
    description: 'Best Buy product API.',
    website: 'https://bestbuyapis.github.io/api-reference',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'ebay',
    name: 'eBay',
    category: 'search',
    description: 'eBay Browse & Finding API.',
    website: 'https://developer.ebay.com',
    requiredConfig: [{ key: 'appId', label: 'App ID', type: 'password' }],
  },
  {
    id: 'newegg',
    name: 'Newegg',
    category: 'search',
    description: 'Newegg electronics catalog.',
    website: 'https://newegg.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'target',
    name: 'Target',
    category: 'search',
    description: 'Target product search.',
    website: 'https://target.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'microcenter',
    name: 'Micro Center',
    category: 'search',
    description: 'PC components specialist.',
    website: 'https://microcenter.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'bhphoto',
    name: 'B&H Photo',
    category: 'search',
    description: 'Camera, electronics, pro gear.',
    website: 'https://bhphotovideo.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'costco',
    name: 'Costco',
    category: 'search',
    description: 'Costco wholesale products.',
    website: 'https://costco.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'homedepot',
    name: 'Home Depot',
    category: 'search',
    description: 'Home improvement products.',
    website: 'https://homedepot.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'lowes',
    name: "Lowe's",
    category: 'search',
    description: 'Home improvement retailer.',
    website: 'https://lowes.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'etsy',
    name: 'Etsy',
    category: 'search',
    description: 'Handmade & vintage marketplace.',
    website: 'https://developer.etsy.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'aliexpress',
    name: 'AliExpress',
    category: 'search',
    description: 'Chinese marketplace products.',
    website: 'https://aliexpress.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'google-shopping',
    name: 'Google Shopping',
    category: 'search',
    description: 'Google product search & comparison.',
    website: 'https://shopping.google.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'bing-shopping',
    name: 'Bing Shopping',
    category: 'search',
    description: 'Microsoft Bing product search.',
    website: 'https://bing.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'datafor-seo',
    name: 'DataForSEO',
    category: 'search',
    description: 'Shopping SERP data API.',
    website: 'https://dataforseo.com',
    requiredConfig: [
      { key: 'login', label: 'Login', type: 'text' },
      { key: 'password', label: 'Password', type: 'password' },
    ],
  },
  {
    id: 'rainforest',
    name: 'Rainforest API',
    category: 'search',
    description: 'Amazon product data at scale.',
    website: 'https://rainforestapi.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'dell',
    name: 'Dell',
    category: 'search',
    description: 'Dell computers & peripherals.',
    website: 'https://dell.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'apple',
    name: 'Apple',
    category: 'search',
    description: 'Apple products & accessories.',
    website: 'https://apple.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'nike',
    name: 'Nike',
    category: 'search',
    description: 'Nike footwear & apparel.',
    website: 'https://nike.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'rei',
    name: 'REI',
    category: 'search',
    description: 'Outdoor gear & equipment.',
    website: 'https://rei.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'tavily',
    name: 'Tavily',
    category: 'search',
    description: 'AI-optimized search built for LLM agents.',
    website: 'https://tavily.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    free: true,
    freeTier: '1,000 searches/month free',
  },
  {
    id: 'exa',
    name: 'Exa',
    category: 'search',
    description: 'Neural search engine for finding similar content.',
    website: 'https://exa.ai',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'firecrawl',
    name: 'Firecrawl',
    category: 'search',
    description: 'Web scraping and crawling API for AI.',
    website: 'https://firecrawl.dev',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
    free: true,
    freeTier: '500 pages/month free',
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    category: 'search',
    description: 'Privacy-focused search (no API key needed).',
    website: 'https://duckduckgo.com',
    requiredConfig: [],
    free: true,
    freeTier: 'Free (no API key)',
  },
  {
    id: 'custom-search',
    name: 'Custom Search API',
    category: 'search',
    description: 'Connect any search API with a custom endpoint.',
    website: '',
    requiredConfig: [{ key: 'baseUrl', label: 'Endpoint URL', type: 'text' }],
    optionalConfig: [
      { key: 'apiKey', label: 'API Key', type: 'text' },
      { key: 'headers', label: 'Custom Headers (JSON)', type: 'text' },
    ],
  },
];

// ─── Price Tracking Providers (13) ───

export const PRICE_PROVIDERS: CatalogEntry[] = [
  {
    id: 'keepa',
    name: 'Keepa',
    category: 'price',
    description: 'Amazon price history & tracking.',
    website: 'https://keepa.com',
    apiKeyUrl: 'https://keepa.com/#!api',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'camelcamelcamel',
    name: 'CamelCamelCamel',
    category: 'price',
    description: 'Amazon price alerts & history.',
    website: 'https://camelcamelcamel.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'priceapi',
    name: 'PriceAPI',
    category: 'price',
    description: 'Multi-retailer price monitoring.',
    website: 'https://priceapi.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'google-shopping-price',
    name: 'Google Shopping',
    category: 'price',
    description: 'Google price comparison.',
    website: 'https://shopping.google.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'prisync',
    name: 'Prisync',
    category: 'price',
    description: 'Competitor price tracking.',
    website: 'https://prisync.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'pricerunner',
    name: 'PriceRunner',
    category: 'price',
    description: 'European price comparison.',
    website: 'https://pricerunner.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'idealo',
    name: 'Idealo',
    category: 'price',
    description: 'German price comparison.',
    website: 'https://idealo.de',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'slickdeals',
    name: 'Slickdeals',
    category: 'price',
    description: 'Community deal aggregator.',
    website: 'https://slickdeals.net',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'honey',
    name: 'Honey/PayPal',
    category: 'price',
    description: 'Coupon & deal detection.',
    website: 'https://joinhoney.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'rakuten',
    name: 'Rakuten',
    category: 'price',
    description: 'Cashback & price tracking.',
    website: 'https://rakuten.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'dealnews',
    name: 'DealNews',
    category: 'price',
    description: 'Curated deal aggregation.',
    website: 'https://dealnews.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'retailmenot',
    name: 'RetailMeNot',
    category: 'price',
    description: 'Coupon codes & deals.',
    website: 'https://retailmenot.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
  {
    id: 'dataweave',
    name: 'DataWeave',
    category: 'price',
    description: 'Enterprise price intelligence.',
    website: 'https://dataweave.com',
    requiredConfig: [{ key: 'apiKey', label: 'API Key', type: 'password' }],
  },
];

// ─── All Providers ───

export const ALL_PROVIDERS = [...AI_PROVIDERS, ...SEARCH_PROVIDERS, ...PRICE_PROVIDERS];

/** Get catalog entry by ID. */
export function getCatalogEntry(id: string): CatalogEntry | undefined {
  return ALL_PROVIDERS.find((p) => p.id === id);
}

/** Get all providers by category. */
export function getCatalogByCategory(category: ProviderCategoryType): CatalogEntry[] {
  return ALL_PROVIDERS.filter((p) => p.category === category);
}

/** Summary counts for dashboard display. */
export const PROVIDER_COUNTS = {
  ai: AI_PROVIDERS.length,
  search: SEARCH_PROVIDERS.length,
  price: PRICE_PROVIDERS.length,
  total: ALL_PROVIDERS.length,
};
