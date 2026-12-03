import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBraveSearchProvider } from '@/lib/providers/search/brave';

function mockFetch(handler: (url: string) => Response) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      return handler(url);
    })
  );
  return calls;
}

const ok = () =>
  new Response(JSON.stringify({ web: { results: [] }, results: [] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

describe('Brave Search provider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('clamps text-input numbers to Brave limits instead of sending count > 20', async () => {
    const calls = mockFetch(ok);
    const provider = createBraveSearchProvider({ apiKey: 'key', maxResults: '25' });

    await provider!.search('test', { maxResults: 1 });

    const web = calls.find((url) => url.includes('/web/search'));
    expect(web).toBeDefined();
    expect(new URL(web!).searchParams.get('count')).toBe('20');
  });

  it('uses a safesearch value the image endpoint accepts', async () => {
    const calls = mockFetch(ok);
    const provider = createBraveSearchProvider({ apiKey: 'key', enableImages: 'true' });

    await provider!.search('test', { maxResults: 1 });

    const images = calls.find((url) => url.includes('/images/search'));
    expect(images).toBeDefined();
    expect(new URL(images!).searchParams.get('safesearch')).toBe('strict');
  });

  it("surfaces Brave's validation detail in the error message", async () => {
    mockFetch(
      () =>
        new Response(
          JSON.stringify({
            type: 'ErrorResponse',
            error: { status: 422, detail: 'Count should be less than or equal to 20' },
          }),
          { status: 422, headers: { 'content-type': 'application/json' } }
        )
    );
    const provider = createBraveSearchProvider({ apiKey: 'key' });

    await expect(provider!.search('test')).rejects.toThrow(
      'Brave Search API error (422): Count should be less than or equal to 20'
    );
  });
});
