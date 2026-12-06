import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getProviderManager } from '@/lib/providers';
import { GET } from '@/app/api/searchos/suggest/route';

vi.mock('@/lib/auth', () => ({
  getCurrentUser: async () => ({ id: 'user-1' }),
}));

vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: () => ({ allowed: true, retryAfterSeconds: 0 }),
}));

vi.mock('@/lib/providers', () => ({
  getProviderManager: vi.fn(),
}));

function request(query: string) {
  return new Request(`http://derlist.test/api/searchos/suggest?q=${encodeURIComponent(query)}`);
}

describe('GET /api/searchos/suggest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SEARCHOS_URL;
    delete process.env.SEARCHOS_API_KEY;
  });

  afterEach(() => {
    delete process.env.SEARCHOS_URL;
    delete process.env.SEARCHOS_API_KEY;
  });

  it('falls back to Brave suggestions without SearchOS', async () => {
    const suggestions = vi
      .fn()
      .mockResolvedValue([
        { query: 'keychron q1 pro' },
        { query: 'keychron keyboard' },
        { query: '  keychron q1 pro  ' },
      ]);
    vi.mocked(getProviderManager).mockReturnValue({
      getSearchProvider: vi.fn().mockResolvedValue({ id: 'brave', suggestions }),
    } as never);

    const response = await GET(request('keychron'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(suggestions).toHaveBeenCalledWith('keychron', { count: 6 });
    expect(body).toEqual({
      success: true,
      suggestions: ['keychron q1 pro', 'keychron keyboard'],
    });
  });

  it('returns an empty list when no fallback provider is configured', async () => {
    vi.mocked(getProviderManager).mockReturnValue({
      getSearchProvider: vi.fn().mockResolvedValue(null),
    } as never);

    const response = await GET(request('keychron'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ success: true, suggestions: [] });
  });

  it('fails silently when the Brave suggestion request errors', async () => {
    vi.mocked(getProviderManager).mockReturnValue({
      getSearchProvider: vi.fn().mockResolvedValue({
        id: 'brave',
        suggestions: vi.fn().mockRejectedValue(new Error('Brave unavailable')),
      }),
    } as never);

    const response = await GET(request('keychron'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ success: false, suggestions: [] });
  });
});
