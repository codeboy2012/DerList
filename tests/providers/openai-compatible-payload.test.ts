import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenRouterProvider } from '@/lib/providers/openrouter';

describe('OpenAI-compatible request payload', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses max_completion_tokens without temperature for GPT-6', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }],
          model: 'gpt-6.2-sol',
          usage: { total_tokens: 4 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createOpenRouterProvider({
      apiKey: 'sk-test',
      model: 'gpt-6.2-sol',
      baseUrl: 'https://api.openai.com/v1/chat/completions',
      fallbackModels: [],
      providerName: 'OpenAI',
      supportsTemperature: false,
      maxTokensParameter: 'max_completion_tokens',
    });

    const result = await provider?.chat([{ role: 'user', content: 'Hi' }], { maxTokens: 1024 });

    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(request.body as string);

    expect(body.max_completion_tokens).toBe(1024);
    expect(body).not.toHaveProperty('max_tokens');
    expect(body).not.toHaveProperty('temperature');
    expect(result?.content).toBe('OK');
  });
});
