import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getProviderManager } from '@/lib/providers';
import { GET } from '@/app/api/searchos/search/route';

vi.mock('@/lib/auth', () => ({
  getCurrentUser: async () => ({ id: 'user-1' }),
}));

vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: () => ({ allowed: true, retryAfterSeconds: 0 }),
}));

vi.mock('@/lib/providers', () => ({
  getProviderManager: vi.fn(),
}));

function request(path: string) {
  return new Request(`http://derlist.test/api/searchos/search${path}`);
}

describe('GET /api/searchos/search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProviderManager).mockReturnValue({
      getSearchProvider: vi.fn().mockResolvedValue(null),
    } as never);
    process.env.SEARCHOS_URL = 'http://gateway.test:8000/';
    process.env.SEARCHOS_API_KEY = 'gateway-secret';
  });

  afterEach(() => {
    delete process.env.SEARCHOS_URL;
    delete process.env.SEARCHOS_API_KEY;
    vi.unstubAllGlobals();
  });

  it('explains setup when SearchOS is not configured', async () => {
    delete process.env.SEARCHOS_URL;

    const response = await GET(request('?q=keyboard'));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.code).toBe('not_configured');
    expect(body.error).toContain('SEARCHOS_URL');
  });

  it('forwards only read-only search parameters with the server-side key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          query: 'keyboard',
          results: [
            {
              title: 'Keychron Q1 Pro',
              url: 'https://www.keychron.com/products/q1-pro',
              domain: 'www.keychron.com',
              snippet: 'A wireless mechanical keyboard.',
              score: 8.7,
            },
          ],
          total: 1,
          took_ms: 120,
          providers: ['web'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await GET(request('?q=keyboard&time=week&domains=www.amazon.com,bestbuy.com'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      success: true,
      query: 'keyboard',
      total: 1,
      tookMs: 120,
      providers: ['web'],
    });
    expect(body.results[0]).toMatchObject({
      title: 'Keychron Q1 Pro',
      url: 'https://www.keychron.com/products/q1-pro',
      domain: 'keychron.com',
      score: 8.7,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [target, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    const forwarded = new URL(String(target));
    expect(forwarded.origin + forwarded.pathname).toBe('http://gateway.test:8000/v1/search');
    expect(forwarded.searchParams.get('q')).toBe('keyboard');
    expect(forwarded.searchParams.get('sources')).toBe('web');
    expect(forwarded.searchParams.get('time_range')).toBe('week');
    expect(forwarded.searchParams.getAll('domains')).toEqual(['amazon.com', 'bestbuy.com']);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer gateway-secret');
  });

  it('falls back to the configured Brave provider when SearchOS is not configured', async () => {
    delete process.env.SEARCHOS_URL;
    const webSearch = vi.fn().mockResolvedValue([
      {
        title: 'Keychron Q1 Pro',
        url: 'https://www.keychron.com/products/q1-pro',
        description: 'A wireless mechanical keyboard.',
      },
    ]);
    vi.mocked(getProviderManager).mockReturnValue({
      getSearchProvider: vi.fn().mockResolvedValue({ id: 'brave', webSearch }),
    } as never);

    const response = await GET(request('?q=keyboard'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(webSearch).toHaveBeenCalledWith('keyboard', { count: 12 });
    expect(body).toMatchObject({
      success: true,
      query: 'keyboard',
      total: 1,
      providers: ['brave'],
    });
    expect(body.results[0]).toMatchObject({
      title: 'Keychron Q1 Pro',
      url: 'https://www.keychron.com/products/q1-pro',
      domain: 'keychron.com',
      snippet: 'A wireless mechanical keyboard.',
    });
  });

  it('does not leak the gateway key when SearchOS rejects it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Gateway key rejected' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const response = await GET(request('?q=keyboard'));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.code).toBe('gateway_error');
    expect(JSON.stringify(body)).not.toContain('gateway-secret');
  });
});
