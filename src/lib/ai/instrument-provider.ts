/**
 * Provider instrumentation.
 *
 * Every server-side AI call goes through ProviderManager. Wrapping the provider
 * there means autofill, research, enrichment, organizer suggestions, provider
 * tests and the assistant all appear in Show Logs without touching each route.
 */

import type { AIFeature } from '@/lib/providers/models';
import type { AIProvider } from '@/lib/providers/types';
import { finishAiLog, startAiLog } from './logs';

const LOGGED_PROVIDER = Symbol.for('derlist.ai-logged-provider');

interface LoggedAIProvider extends AIProvider {
  [LOGGED_PROVIDER]?: true;
}

const FEATURE_SCOPES: Record<AIFeature, string> = {
  aiChat: 'Assistant',
  aiAutoFill: 'Product AI',
  aiOrganizer: 'Organizer',
  duplicateDetection: 'Duplicate check',
  productSummaries: 'Summaries',
};

export function withAiLogging(
  provider: AIProvider,
  userId: string,
  feature?: AIFeature
): AIProvider {
  const alreadyLogged = provider as LoggedAIProvider;
  if (alreadyLogged[LOGGED_PROVIDER]) return provider;

  const scope = feature ? FEATURE_SCOPES[feature] : 'AI';

  const logged: LoggedAIProvider = {
    id: provider.id,
    name: provider.name,
    isAvailable: () => provider.isAvailable(),

    async chat(messages, options) {
      const startedAt = Date.now();
      const entry = startAiLog({
        userId,
        scope,
        provider: provider.name,
        model: options?.model,
      });

      try {
        const response = await provider.chat(messages, options);
        finishAiLog(entry.id, userId, {
          status: 'done',
          message: response.fallbackUsed
            ? `Answered with ${response.model} after a model fallback`
            : 'Response received',
          model: response.model,
          durationMs: Date.now() - startedAt,
          tokensUsed: response.tokensUsed,
        });
        return response;
      } catch (error) {
        finishAiLog(entry.id, userId, {
          status: 'error',
          message: error instanceof Error ? error.message : 'Request failed',
          durationMs: Date.now() - startedAt,
        });
        throw error;
      }
    },
  };

  Object.defineProperty(logged, LOGGED_PROVIDER, {
    value: true,
    enumerable: false,
  });

  return logged;
}
