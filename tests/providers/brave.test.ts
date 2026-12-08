import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBraveSearchProvider } from '@/lib/providers/search/brave';

interface FetchCall {
  url: string;
  init?: RequestInit;
}

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      return handler(url, init);
    })
  );
  return calls;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const ok = () => json({ web: { results: [] }, results: [] });

function provider(config: Record<string, unknown> = {}) {
  return createBraveSearchProvider({ apiKey: 'key', ...config })!;
}

describe('Brave Search provider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('clamps text-input numbers to Brave limits instead of sending count > 20', async () => {
    const calls = mockFetch(ok);

    await provider({ maxResults: '25' }).search('test');

    const web = calls.find((call) => call.url.includes('/web/search'));
    expect(web).toBeDefined();
    expect(new URL(web!.url).searchParams.get('count')).toBe('20');
  });

  it('uses a safesearch value the image endpoint accepts', async () => {
    const calls = mockFetch(ok);

    await provider({ enableImages: 'true', safesearch: 'moderate' }).search('test', {
      maxResults: 1,
    });

    const web = calls.find((call) => call.url.includes('/web/search'));
    const images = calls.find((call) => call.url.includes('/images/search'));
    expect(web).toBeDefined();
    expect(new URL(web!.url).searchParams.get('safesearch')).toBe('moderate');
    expect(images).toBeDefined();
    expect(new URL(images!.url).searchParams.get('safesearch')).toBe('strict');
  });

  it("surfaces Brave's validation detail in the error message", async () => {
    mockFetch(() =>
      json(
        {
          type: 'ErrorResponse',
          error: { status: 422, detail: 'Count should be less than or equal to 20' },
        },
        422
      )
    );

    await expect(provider().search('test')).rejects.toThrow(
      'Brave Search API error (422): Count should be less than or equal to 20'
    );
  });

  it('returns typed web suggestions and clamps the requested count', async () => {
    const calls = mockFetch(() =>
      json({
        query: { original: 'keych' },
        results: [
          { query: 'keychron q1', type: 'query' },
          { query: 'keychron q1 pro', type: 'query' },
        ],
      })
    );

    const suggestions = await provider().suggestions('keych', { count: 99 });

    const url = new URL(calls[0].url);
    expect(url.pathname).toBe('/res/v1/suggest/search');
    expect(url.searchParams.get('q')).toBe('keych');
    expect(url.searchParams.get('count')).toBe('20');
    expect(suggestions.map((suggestion) => suggestion.query)).toEqual([
      'keychron q1',
      'keychron q1 pro',
    ]);
  });

  it('parses spell-check corrections', async () => {
    mockFetch(() =>
      json({
        query: { original: 'artifial inteligence' },
        results: [{ query: 'artificial intelligence' }],
      })
    );

    const result = await provider().spellCheck('artifial inteligence');

    expect(result.original).toBe('artifial inteligence');
    expect(result.corrected).toBe('artificial intelligence');
    expect(result.results).toEqual(['artificial intelligence']);
  });

  it('follows the rich callback flow from web search', async () => {
    const calls = mockFetch((url) => {
      if (url.includes('/web/rich')) {
        return json({
          type: 'rich',
          results: [
            {
              type: 'rich',
              subtype: 'weather',
              weather: { location: { name: 'London' } },
            },
          ],
        });
      }
      return json({
        web: { results: [] },
        rich: { hint: { callback_key: 'callback-123', vertical: 'weather' } },
      });
    });

    const results = await provider().richSearchForQuery('weather in london');

    expect(calls).toHaveLength(2);
    expect(new URL(calls[0].url).searchParams.get('enable_rich_callback')).toBe('true');
    expect(new URL(calls[1].url).searchParams.get('callback_key')).toBe('callback-123');
    expect(results[0]).toMatchObject({ subtype: 'weather' });
  });

  it('loads local POIs and POI descriptions', async () => {
    const calls = mockFetch((url) => {
      if (url.includes('/local/descriptions')) {
        return json({
          type: 'local_descriptions',
          results: [{ type: 'local_description', id: 'loc-1', description: 'A quiet café.' }],
        });
      }
      return json({
        type: 'local_pois',
        results: [
          {
            id: 'loc-1',
            title: 'Café One',
            url: 'https://example.com/cafe',
            description: 'Coffee',
            postal_address: { displayAddress: '1 Main Street' },
            contact: { telephone: '+1 555 0100' },
            rating: { rating: 4.6, count: 42 },
            categories: ['Cafe'],
          },
        ],
      });
    });

    const pois = await provider().localPois(['loc-1', 'loc-2'], { units: 'metric' });

    const poisUrl = new URL(calls[0].url);
    expect(poisUrl.pathname).toBe('/res/v1/local/pois');
    expect(poisUrl.searchParams.getAll('ids')).toEqual(['loc-1', 'loc-2']);
    expect(pois[0]).toMatchObject({
      id: 'loc-1',
      title: 'Café One',
      address: '1 Main Street',
      rating: 4.6,
      reviewCount: 42,
    });
  });

  it('uses the admin key for usage reporting and never the search token', async () => {
    const calls = mockFetch(() =>
      json({
        object: 'list',
        data: [],
        api_keys: {},
        plans: {},
        has_more: false,
        data_refreshed_at: '2026-12-06T00:00:00Z',
      })
    );

    await provider({ adminKey: 'bsk_admin_test' }).usage({
      startingAt: '2026-12-01T00:00:00.000Z',
      bucketWidth: '1d',
      endpoints: 'web',
    });

    const call = calls[0];
    expect(new URL(call.url).pathname).toBe('/admin/v1/usage');
    expect(new URL(call.url).searchParams.get('starting_at')).toBe('2026-12-01T00:00:00.000Z');
    expect(new URL(call.url).searchParams.getAll('endpoints')).toEqual(['web']);
    const headers = new Headers(call.init?.headers);
    expect(headers.get('authorization')).toBe('Bearer bsk_admin_test');
    expect(headers.get('x-subscription-token')).toBeNull();
  });

  it('explains that usage reporting needs an admin key', async () => {
    await expect(provider().usage({ startingAt: '2026-12-01T00:00:00.000Z' })).rejects.toThrow(
      'Admin API key'
    );
  });
});
