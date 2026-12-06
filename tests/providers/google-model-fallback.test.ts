import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleGeminiProvider, recommendedModelFromError } from '@/lib/providers/google-gemini';

function geminiSuccess(text: string) {
  return new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Gemini retired-model recovery', () => {
  it('reads the replacement model from the API error', () => {
    const error = JSON.stringify({
      error: {
        code: 404,
        message:
          'This model models/gemini-4-argon is no longer available to new users. Please update your code to use models/gemini-4-carbon for the latest features and improvements.',
        status: 'NOT_FOUND',
      },
    });

    expect(recommendedModelFromError(error)).toBe('gemini-4-carbon');
  });

  it('ignores errors that do not name a replacement model', () => {
    expect(recommendedModelFromError('{"error":{"message":"API key not valid"}}')).toBeNull();
    expect(recommendedModelFromError('Google Gemini returned empty response')).toBeNull();
  });

  it('retries the model named in a 404 before failing', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              message:
                'This model models/gemini-4-argon is no longer available. Please use models/gemini-4-carbon.',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(geminiSuccess('Hello'));
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GoogleGeminiProvider({ apiKey: 'test', model: 'gemini-4-argon' });
    const response = await provider.chat([{ role: 'user', content: 'hi' }]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(response.model).toBe('gemini-4-carbon');
    expect(response.requestedModel).toBe('gemini-4-argon');
    expect(response.fallbackUsed).toBe(true);
    expect(response.content).toBe('Hello');
  });

  it('falls back to another model when the chosen one is out of quota', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED' } }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(geminiSuccess('Hello from hydrogen'));
    vi.stubGlobal('fetch', fetchMock);

    const provider = new GoogleGeminiProvider({ apiKey: 'test', model: 'gemini-4-carbon' });
    const response = await provider.chat([{ role: 'user', content: 'hi' }]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryUrl = String(fetchMock.mock.calls[1]?.[0]);
    expect(retryUrl).toContain('gemini-4-hydrogen:generateContent');
    expect(response.model).toBe('gemini-4-hydrogen');
    expect(response.fallbackUsed).toBe(true);
    expect(response.content).toBe('Hello from hydrogen');
  });
});
