import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentUser } from '@/lib/auth';
import { getProviderManager } from '@/lib/providers';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { GET } from '@/app/api/products/suggest/route';

vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/providers', () => ({ getProviderManager: vi.fn() }));

function request(query: string) {
  return new Request(`http://derlist.test/api/products/suggest?q=${encodeURIComponent(query)}`);
}

function mockProvider(provider: unknown) {
  vi.mocked(getProviderManager).mockReturnValue({
    getSearchProvider: vi.fn().mockResolvedValue(provider),
  } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user-1' } as never);
  vi.mocked(checkRateLimit).mockReturnValue({
    allowed: true,
    retryAfterSeconds: 0,
    remaining: 10,
  });
  mockProvider(null);
});

describe('GET /api/products/suggest', () => {
  it('requires authentication', async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce(null);

    const response = await GET(request('keychron'));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ success: false, suggestions: [] });
  });

  it('returns nothing for a too-short query', async () => {
    const response = await GET(request('k'));

    expect(await response.json()).toEqual({ success: true, suggestions: [] });
    expect(getProviderManager).not.toHaveBeenCalled();
  });

  it('returns trimmed, deduplicated Brave suggestions', async () => {
    const suggestions = vi
      .fn()
      .mockResolvedValue([
        { query: 'keychron q1 pro' },
        { query: ' keychron q1 pro ' },
        { query: 'keychron keyboard' },
      ]);
    mockProvider({ id: 'brave', suggestions });

    const response = await GET(request('keychron'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(suggestions).toHaveBeenCalledWith('keychron', { count: 6 });
    expect(body).toEqual({
      success: true,
      suggestions: ['keychron q1 pro', 'keychron keyboard'],
    });
  });

  it('returns no suggestions when the active provider is not Brave', async () => {
    mockProvider({ id: 'serpapi' });

    const response = await GET(request('keychron'));

    expect(await response.json()).toEqual({ success: true, suggestions: [] });
  });

  it('fails silently when Brave suggestions error', async () => {
    mockProvider({
      id: 'brave',
      suggestions: vi.fn().mockRejectedValue(new Error('Brave unavailable')),
    });

    const response = await GET(request('keychron'));

    expect(await response.json()).toEqual({ success: false, suggestions: [] });
  });
});
