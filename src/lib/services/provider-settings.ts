/**
 * Provider Settings Service
 *
 * CRUD, validation and testing for the product search providers.
 */

import { ProviderManager } from '@/lib/providers';
import {
  assertProviderGloballyEnabled,
  isProviderGloballyEnabled,
  providerGloballyDisabledMessage,
} from '@/lib/providers/global-policy';
import type { SearchProvider } from '@/lib/providers/types';
import {
  ProviderRepository,
  type ProviderConfig,
  type ProviderConfigCreateInput,
  type ProviderConfigUpdateInput,
} from '@/lib/repositories';

export interface ProviderEditState {
  id: string;
  providerId: string;
  name: string;
  category: string;
  hasApiKey: boolean;
  hasAdminKey: boolean;
}

/** PATCH semantics; secrets left blank are preserved. */
export interface ProviderSettingsUpdateInput extends ProviderConfigUpdateInput {
  clearAdminKey?: boolean;
}

export interface TestResult {
  success: boolean;
  message: string;
  latency?: number;
  status: 'HEALTHY' | 'UNHEALTHY' | 'UNKNOWN';
  logs?: string[];
}

const TEST_TIMEOUT_MS = 20_000;

export class ProviderSettingsService {
  constructor(private readonly providers: ProviderManager) {}

  async getUserProviders(userId: string): Promise<ProviderConfig[]> {
    return ProviderRepository.listAll(userId);
  }

  async addProvider(input: ProviderConfigCreateInput): Promise<ProviderConfig> {
    if (input.category !== 'SHOPPING_SEARCH') {
      throw new Error('DerList only supports product search providers.');
    }

    const { getCatalogEntry } = await import('@/lib/providers/registry/catalog');
    const catalogEntry = getCatalogEntry(input.providerId);
    if (!catalogEntry) {
      throw new Error(`Unknown provider: ${input.providerId}`);
    }

    await assertProviderGloballyEnabled(input.providerId);

    for (const field of catalogEntry.requiredConfig) {
      if (!input.config[field.key]) {
        throw new Error(`${field.label} is required.`);
      }
    }

    // A newly added search provider becomes the default so Product Lookup uses
    // it immediately, without a second configuration step.
    await ProviderRepository.clearDefault(input.userId, input.category);

    return ProviderRepository.create({
      ...input,
      isDefault: true,
    });
  }

  /** Safe status for the edit dialog. Never returns API keys or other secrets. */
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

  async deleteProvider(id: string, userId: string): Promise<void> {
    await ProviderRepository.delete(id, userId);
  }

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

    if (!config.enabled) {
      return {
        success: false,
        message: 'This provider is disabled for this account. Enable it before testing.',
        status: 'UNKNOWN',
        logs: ['No request was sent because this provider is disabled for the account.'],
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
    log('Sending a one-result product search...');

    try {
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

      const searchProvider = provider as SearchProvider;
      const results = await withTimeout(
        searchProvider.search('wireless headphones', { maxResults: 1 }),
        TEST_TIMEOUT_MS
      );

      const latency = Date.now() - start;
      log(`Search returned ${results.length} result(s).`);
      log(`Completed in ${formatDuration(latency)}.`);

      await ProviderRepository.updateHealth(id, true);
      return {
        success: true,
        message: `Connected — ${results.length} result${results.length === 1 ? '' : 's'} in ${formatDuration(latency)}`,
        latency,
        status: 'HEALTHY',
        logs,
      };
    } catch (error) {
      const latency = Date.now() - start;
      const rawMessage = error instanceof Error ? error.message : 'Test failed.';
      const message = rawMessage.includes('No reply within')
        ? `No reply within ${TEST_TIMEOUT_MS / 1000} seconds — the provider timed out.`
        : sanitizeDiagnostics(rawMessage).slice(0, 300);

      log(`Error: ${rawMessage}`);
      log(`Elapsed: ${formatDuration(latency)}.`);

      const transient = /timeout|timed out|rate limit|429|503|ECONN|fetch failed/i.test(rawMessage);
      const status = transient ? ('UNKNOWN' as const) : ('UNHEALTHY' as const);
      await ProviderRepository.updateHealth(id, false, message, status);

      return { success: false, message, latency, status, logs };
    }
  }

  async getProviderSummary(userId: string) {
    const configs = await ProviderRepository.listAll(userId);
    const hasSearch = configs.some(
      (config) => config.category === 'SHOPPING_SEARCH' && config.enabled
    );

    return {
      totalConfigured: configs.length,
      hasSearch,
      configs: configs.map((config) => ({
        id: config.id,
        providerId: config.providerId,
        name: config.name,
        category: config.category,
        enabled: config.enabled,
        priority: config.priority,
        isDefault: config.isDefault,
      })),
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const handle = setTimeout(() => reject(new Error('No reply within the timeout')), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(handle);
        resolve(value);
      },
      (error) => {
        clearTimeout(handle);
        reject(error);
      }
    );
  });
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
