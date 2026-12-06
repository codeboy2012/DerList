/**
 * Google Gemini API Provider
 *
 * Direct access to Gemini models via the Google AI Studio API (generativelanguage.googleapis.com).
 * Simpler setup than Vertex AI — just needs an API key from AI Studio.
 *
 * Endpoint: https://generativelanguage.googleapis.com/v1/models/{MODEL}:generateContent
 * Authentication: x-goog-api-key header (never put the key in the URL).
 */

import type { AIOptions, AIProvider, AIResponse, Message } from './types';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1/models';
const DEFAULT_MODEL = 'gemini-4-carbon';

/** Models to try when the selected model is rate-limited, over quota, or unavailable. */
const QUOTA_FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash', 'gemini-3.0-flash'];
const RETRYABLE_MODEL_STATUS = new Set([429, 500, 502, 503, 504]);

/**
 * Providers retire model ids for new keys even while older keys keep working.
 * Their 404 names the replacement ("use models/gemini-4-carbon"); pull it out
 * so a configured or tier-selected retired id can recover without user action.
 */
export function recommendedModelFromError(errorText: string): string | null {
  const match = errorText.match(/use\s+(?:the\s+)?(?:model\s+)?models\/([A-Za-z0-9._-]+)/i);
  // The id may be followed by sentence punctuation ("...use models/x.").
  return match?.[1]?.replace(/[.,;:]+$/, '') || null;
}

interface GeminiConfig {
  apiKey: string;
  model?: string;
}

function toGeminiFormat(messages: Message[]): {
  systemInstruction?: { parts: { text: string }[] };
  contents: { role: string; parts: { text: string }[] }[];
} {
  const system = messages.filter((m) => m.role === 'system');
  const conversation = messages.filter((m) => m.role !== 'system');

  const systemInstruction =
    system.length > 0
      ? { parts: [{ text: system.map((m) => m.content).join('\n\n') }] }
      : undefined;

  const contents = conversation.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  return { systemInstruction, contents };
}

export class GoogleGeminiProvider implements AIProvider {
  readonly id = 'google';
  readonly name = 'Google Gemini';

  private readonly apiKey: string;
  private readonly model: string;

  constructor(config: GeminiConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model?.trim() || DEFAULT_MODEL;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey);
  }

  async chat(messages: Message[], options?: AIOptions): Promise<AIResponse> {
    const requestedModel = options?.model ?? this.model;
    let model = requestedModel;
    const maxTokens = options?.maxTokens ?? 1024;
    const temperature = options?.temperature ?? 0.7;

    const { systemInstruction, contents } = toGeminiFormat(messages);

    const body: Record<string, unknown> = {
      contents,
      generationConfig: {
        maxOutputTokens: maxTokens,
        temperature,
      },
    };

    if (systemInstruction) {
      body.systemInstruction = systemInstruction;
    }

    if (options?.json) {
      (body.generationConfig as Record<string, unknown>).responseMimeType = 'application/json';
    }

    const request = (modelId: string) =>
      fetch(`${GEMINI_API_BASE}/${modelId}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
        signal: options?.signal,
      });

    let response = await request(model);
    let fallbackUsed = false;
    const attempted = new Set([model]);
    let firstErrorText = '';
    let lastErrorText = '';

    // Recover from ids the provider retired (404 names a replacement) and from
    // free-tier keys that have no quota for the chosen model (429). A 429 is
    // often per-model, so another model on the same key can still work.
    for (let attempt = 0; attempt < 3 && !response.ok; attempt++) {
      const errorText = await response.text();
      if (!firstErrorText) firstErrorText = errorText;
      lastErrorText = errorText;

      const replacement = recommendedModelFromError(errorText);
      const candidates = RETRYABLE_MODEL_STATUS.has(response.status)
        ? QUOTA_FALLBACK_MODELS
        : response.status === 404 && replacement
          ? [replacement]
          : [];
      const next = candidates.find((candidate) => candidate && !attempted.has(candidate));
      if (!next) break;

      model = next;
      attempted.add(model);
      fallbackUsed = true;
      response = await request(model);
    }

    if (!response.ok) {
      const sanitized = (lastErrorText || firstErrorText).replace(/key=[^&\s"]+/gi, 'key=***');
      throw new Error(`Google Gemini API error (${response.status}): ${sanitized}`);
    }

    const data = await response.json();

    const candidate = data.candidates?.[0];
    if (!candidate?.content?.parts?.[0]?.text) {
      const blockReason = candidate?.finishReason ?? data.promptFeedback?.blockReason;
      throw new Error(
        blockReason
          ? `Google Gemini: Response blocked (${blockReason})`
          : 'Google Gemini returned empty response'
      );
    }

    const content = candidate.content.parts.map((p: { text: string }) => p.text).join('');
    const usage = data.usageMetadata;

    return {
      content,
      model,
      requestedModel: fallbackUsed ? requestedModel : undefined,
      fallbackUsed,
      tokensUsed: usage
        ? (usage.promptTokenCount ?? 0) + (usage.candidatesTokenCount ?? 0)
        : undefined,
      finishReason: candidate.finishReason,
    };
  }
}

export function createGoogleGeminiProvider(
  config: Record<string, unknown>
): GoogleGeminiProvider | null {
  const apiKey = config.apiKey as string | undefined;
  if (!apiKey) return null;

  return new GoogleGeminiProvider({
    apiKey,
    model: (config.model as string) || undefined,
  });
}
