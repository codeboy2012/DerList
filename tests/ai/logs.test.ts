import { afterEach, describe, expect, it, vi } from 'vitest';
import { withAiLogging } from '@/lib/ai/instrument-provider';
import {
  __resetAiLogsForTests,
  finishAiLog,
  recentAiLogs,
  startAiLog,
  subscribeAiLogs,
} from '@/lib/ai/logs';
import type { AIProvider } from '@/lib/providers/types';

afterEach(() => {
  __resetAiLogsForTests();
});

describe('AI activity log store', () => {
  it('keeps entries scoped to their owner and updates the same row when finished', () => {
    const started = startAiLog({
      userId: 'user-a',
      scope: 'Assistant',
      provider: 'Gemini',
    });

    expect(recentAiLogs('user-a')).toHaveLength(1);
    expect(recentAiLogs('user-a')[0]).toMatchObject({
      id: started.id,
      status: 'running',
      scope: 'Assistant',
    });
    expect(recentAiLogs('user-b')).toEqual([]);

    const finished = finishAiLog(started.id, 'user-a', {
      status: 'done',
      model: 'gemini-4-carbon',
      durationMs: 1250,
      tokensUsed: 42,
    });

    expect(finished).toMatchObject({
      status: 'done',
      message: 'Response received',
      model: 'gemini-4-carbon',
      durationMs: 1250,
      tokensUsed: 42,
    });
    expect(recentAiLogs('user-a')).toHaveLength(1);
    expect(recentAiLogs('user-a')[0].status).toBe('done');
    expect(finishAiLog(started.id, 'user-b', { status: 'done' })).toBeNull();
  });

  it('notifies subscribers, redacts credentials and caps retained entries', () => {
    const received = vi.fn();
    const unsubscribe = subscribeAiLogs('user-a', received);

    const started = startAiLog({ userId: 'user-a', scope: 'Product AI' });
    finishAiLog(started.id, 'user-a', {
      status: 'error',
      message: 'Request failed: Bearer sk-or-secret-token-123456',
    });
    unsubscribe();

    expect(received).toHaveBeenCalledTimes(2);
    expect(recentAiLogs('user-a')[0].message).toContain('Bearer [redacted]');
    expect(recentAiLogs('user-a')[0].message).not.toContain('secret-token');

    for (let index = 0; index < 90; index += 1) {
      startAiLog({ userId: 'user-b', scope: `Scope ${index}` });
    }
    expect(recentAiLogs('user-b')).toHaveLength(80);
  });
});

describe('provider logging instrumentation', () => {
  it('records scope, provider and the actual response model without storing prompts', async () => {
    const chat = vi.fn(async () => ({
      content: 'A private answer',
      model: 'gemini-4-carbon',
      tokensUsed: 18,
    }));
    const provider: AIProvider = {
      id: 'google',
      name: 'Gemini',
      isAvailable: () => true,
      chat,
    };

    const logged = withAiLogging(provider, 'user-a', 'aiAutoFill');
    const response = await logged.chat([
      { role: 'user', content: 'My secret prompt that must not be logged' },
    ]);

    expect(response.content).toBe('A private answer');
    const [entry] = recentAiLogs('user-a');
    expect(entry).toMatchObject({
      scope: 'Product AI',
      provider: 'Gemini',
      status: 'done',
      model: 'gemini-4-carbon',
      tokensUsed: 18,
    });
    expect(JSON.stringify(entry)).not.toContain('secret prompt');
  });

  it('marks failed provider calls as errors and keeps the original failure', async () => {
    const provider: AIProvider = {
      id: 'google',
      name: 'Gemini',
      isAvailable: () => true,
      chat: vi.fn(async () => {
        throw new Error('Rate limited');
      }),
    };

    const logged = withAiLogging(provider, 'user-a', 'aiChat');
    await expect(logged.chat([{ role: 'user', content: 'Hello' }])).rejects.toThrow('Rate limited');

    expect(recentAiLogs('user-a')[0]).toMatchObject({
      scope: 'Assistant',
      status: 'error',
      message: 'Rate limited',
    });
  });
});
