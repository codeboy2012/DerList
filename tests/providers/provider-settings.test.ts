import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderManager } from '@/lib/providers';
import { ProviderRepository } from '@/lib/repositories';
import { ProviderSettingsService } from '@/lib/services/provider-settings';

vi.mock('@/lib/providers', () => ({ ProviderManager: class {} }));
vi.mock('@/lib/repositories', () => ({
  ProviderRepository: {
    findById: vi.fn(),
    updateHealth: vi.fn(),
  },
}));

const configuredProvider = {
  id: 'config-1',
  userId: 'user-1',
  category: 'AI' as const,
  providerId: 'openai',
  name: 'OpenAI',
  enabled: true,
  priority: 0,
  isDefault: true,
  lastStatus: 'UNKNOWN',
  lastError: null,
  config: { model: 'gpt-6.2-sol' },
  createdAt: new Date('2026-11-30T00:00:00.000Z'),
  updatedAt: new Date('2026-11-30T00:00:00.000Z'),
};

function createService(chat: ReturnType<typeof vi.fn>) {
  const manager = {
    getProviderById: vi.fn().mockResolvedValue({ chat }),
  };

  return {
    service: new ProviderSettingsService(manager as unknown as ProviderManager),
    chat,
  };
}

describe('provider settings test action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ProviderRepository.findById).mockResolvedValue(configuredProvider);
    vi.mocked(ProviderRepository.updateHealth).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits for an AI reply and returns sanitized diagnostics', async () => {
    const { service, chat } = createService(
      vi.fn().mockResolvedValue({ content: 'OK', model: 'gpt-6.2-sol' })
    );

    const result = await service.testProvider('config-1', 'user-1');

    expect(chat).toHaveBeenCalledTimes(1);
    expect(chat.mock.calls[0][1]).toMatchObject({ maxTokens: 1024, temperature: 0 });
    expect(chat.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(result.success).toBe(true);
    expect(result.message).toContain('Reply received in');
    expect(result.logs?.join('\n')).toContain('Reply: OK');
  });

  it('returns a timeout message and diagnostics when no reply arrives', async () => {
    vi.useFakeTimers();

    const { service } = createService(vi.fn(() => new Promise<never>(() => {})));

    const pending = service.testProvider('config-1', 'user-1');
    await vi.advanceTimersByTimeAsync(25_000);
    const result = await pending;

    expect(result.success).toBe(false);
    expect(result.message).toBe('No reply within 25 seconds — the provider timed out.');
    expect(result.logs?.join('\n')).toContain('the request was aborted');
    // A slow reply is transient: the provider stays eligible for retries.
    expect(vi.mocked(ProviderRepository.updateHealth)).toHaveBeenCalledWith(
      'config-1',
      false,
      expect.any(String),
      'UNKNOWN'
    );
  });

  it('blocks providers that are out of credits instead of retrying them', async () => {
    const { service } = createService(
      vi
        .fn()
        .mockRejectedValue(
          new Error(
            'OpenAI API error (429): {"error":{"message":"You have no credits remaining.","type":"insufficient_quota","code":"credit_balance_exhausted"}}'
          )
        )
    );

    const result = await service.testProvider('config-1', 'user-1');

    expect(result.success).toBe(false);
    expect(result.message).toBe('Out of credits');
    expect(vi.mocked(ProviderRepository.updateHealth)).toHaveBeenCalledWith(
      'config-1',
      false,
      'Out of credits',
      'UNHEALTHY'
    );
  });

  it('redacts API keys from provider error diagnostics', async () => {
    const { service } = createService(
      vi
        .fn()
        .mockRejectedValue(
          new Error(
            'OpenAI API error (401): {"error":{"message":"Incorrect API key provided: sk-proj-secret123456"}}'
          )
        )
    );

    const result = await service.testProvider('config-1', 'user-1');
    const diagnostics = result.logs?.join('\n') ?? '';

    expect(result.message).toBe('Invalid API key');
    expect(diagnostics).toContain('[redacted-key]');
    expect(diagnostics).not.toContain('secret123456');
    // A definitive failure keeps the provider out of rotation until re-tested.
    expect(vi.mocked(ProviderRepository.updateHealth)).toHaveBeenCalledWith(
      'config-1',
      false,
      'Invalid API key',
      'UNHEALTHY'
    );
  });
});
