import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentUser } from '@/lib/auth';
import { isProviderGloballyEnabled } from '@/lib/providers/global-policy';
import { createBraveSearchProvider } from '@/lib/providers/search/brave';
import { ProviderRepository } from '@/lib/repositories';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { POST } from '@/app/api/providers/brave/query/route';

vi.mock('@/lib/auth', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/providers/global-policy', () => ({ isProviderGloballyEnabled: vi.fn() }));
vi.mock('@/lib/repositories', () => ({
  ProviderRepository: { listByCategory: vi.fn() },
}));
vi.mock('@/lib/providers/search/brave', () => ({
  createBraveSearchProvider: vi.fn(),
}));

const braveConfig = {
  id: 'brave-config',
  userId: 'user-1',
  category: 'SHOPPING_SEARCH' as const,
  providerId: 'brave',
  name: 'Brave Search',
  enabled: true,
  priority: 1,
  isDefault: true,
  lastStatus: 'UNKNOWN',
  lastError: null,
  config: { apiKey: 'search-key', adminKey: 'admin-key' },
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

type BraveMock = Record<string, ReturnType<typeof vi.fn>>;

function request(body: unknown) {
  return new Request('http://derlist.test/api/providers/brave/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

let brave: BraveMock;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user-1' } as never);
  vi.mocked(isProviderGloballyEnabled).mockResolvedValue(true);
  vi.mocked(checkRateLimit).mockReturnValue({
    allowed: true,
    retryAfterSeconds: 0,
    remaining: 10,
  });
  vi.mocked(ProviderRepository.listByCategory).mockResolvedValue([braveConfig]);

  brave = {
    webSearchDetailed: vi.fn().mockResolvedValue({
      query: 'keyboard',
      results: [
        {
          title: 'Keychron Q1 Pro',
          url: 'https://keychron.com/q1-pro',
          description: 'A wireless mechanical keyboard.',
          profile: { name: 'Keychron' },
        },
      ],
      richHint: null,
      locationIds: [],
    }),
    imageSearch: vi.fn().mockResolvedValue([]),
    answers: vi.fn().mockResolvedValue({ answer: 'A keyboard.' }),
    llmContext: vi.fn().mockResolvedValue({ grounding: { generic: [] } }),
    suggestions: vi.fn().mockResolvedValue([{ query: 'keychron q1' }]),
    spellCheck: vi.fn().mockResolvedValue({ corrected: 'keyboard' }),
    richSearchForQuery: vi.fn().mockResolvedValue([]),
    localPois: vi.fn().mockResolvedValue([{ id: 'loc-1', name: 'Keyboard Cafe' }]),
    poiDescriptions: vi.fn().mockResolvedValue({ 'loc-1': 'A cafe with keyboards.' }),
    usage: vi.fn().mockResolvedValue({ data: [], total: 0 }),
  };
  vi.mocked(createBraveSearchProvider).mockReturnValue(brave as never);
});

describe('POST /api/providers/brave/query', () => {
  it('requires authentication', async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce(null);

    const response = await POST(request({ mode: 'web', query: 'keyboard' }));

    expect(response.status).toBe(401);
    expect(createBraveSearchProvider).not.toHaveBeenCalled();
  });

  it('rejects an unknown mode before calling Brave', async () => {
    const response = await POST(request({ mode: 'not-a-mode', query: 'keyboard' }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe('Unknown Brave mode.');
    expect(createBraveSearchProvider).not.toHaveBeenCalled();
  });

  it('refuses to use Brave while an administrator has it disabled', async () => {
    vi.mocked(isProviderGloballyEnabled).mockResolvedValue(false);

    const response = await POST(request({ mode: 'web', query: 'keyboard' }));
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe('provider_disabled');
    expect(body.error).toContain('disabled by the instance administrator');
    expect(ProviderRepository.listByCategory).not.toHaveBeenCalled();
    expect(createBraveSearchProvider).not.toHaveBeenCalled();
  });

  it('reports a missing Brave configuration without leaking setup details', async () => {
    vi.mocked(ProviderRepository.listByCategory).mockResolvedValue([]);

    const response = await POST(request({ mode: 'web', query: 'keyboard' }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.code).toBe('not_configured');
    expect(body.error).toContain('Settings');
    expect(createBraveSearchProvider).not.toHaveBeenCalled();
  });

  it('runs a web search with sanitized options', async () => {
    const response = await POST(
      request({
        mode: 'web',
        query: '  keyboard  ',
        options: { count: 5, safesearch: 'strict', extraSnippets: false, country: 'de' },
      })
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(brave.webSearchDetailed).toHaveBeenCalledWith('keyboard', {
      count: 5,
      country: 'de',
      freshness: undefined,
      extraSnippets: false,
      safesearch: 'strict',
    });
    expect(body).toMatchObject({
      success: true,
      mode: 'web',
      data: { query: 'keyboard' },
    });
  });

  it('clamps LLM context options to Brave-safe values', async () => {
    const response = await POST(
      request({
        mode: 'context',
        query: 'mechanical keyboards',
        options: {
          maximumNumberOfUrls: 999,
          maximumNumberOfTokens: 1000,
          maximumNumberOfTokensPerUrl: 99999,
          contextThresholdMode: 'balanced',
        },
      })
    );

    expect(response.status).toBe(200);
    expect(brave.llmContext).toHaveBeenCalledWith('mechanical keyboards', {
      maximumNumberOfUrls: 50,
      maximumNumberOfTokens: 1024,
      maximumNumberOfTokensPerUrl: 8192,
      contextThresholdMode: 'balanced',
      country: undefined,
      enableSourceMetadata: true,
    });
  });

  it('combines local POIs with generated descriptions', async () => {
    brave.webSearchDetailed.mockResolvedValueOnce({
      query: 'cafe',
      results: [],
      richHint: null,
      locationIds: ['loc-1'],
    });

    const response = await POST(request({ mode: 'local', query: 'cafe' }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(brave.localPois).toHaveBeenCalledWith(['loc-1'], { units: 'metric' });
    expect(body.data.results[0]).toMatchObject({
      id: 'loc-1',
      descriptionGenerated: 'A cafe with keyboards.',
    });
  });

  it('passes usage dates and clamps the reporting limit', async () => {
    const response = await POST(
      request({
        mode: 'usage',
        options: {
          startingAt: '2026-12-01T00:00:00.000Z',
          endingAt: '2026-12-05T00:00:00.000Z',
          bucketWidth: '1mo',
          limit: 999,
        },
      })
    );

    expect(response.status).toBe(200);
    expect(brave.usage).toHaveBeenCalledWith({
      startingAt: '2026-12-01T00:00:00.000Z',
      endingAt: '2026-12-05T00:00:00.000Z',
      bucketWidth: '1mo',
      groupBy: ['endpoint'],
      limit: 168,
    });
  });

  it('surfaces Brave rate limits as 429 without exposing credentials', async () => {
    brave.answers.mockRejectedValueOnce(
      new Error('Brave Search API error (429): too many requests')
    );

    const response = await POST(request({ mode: 'answers', query: 'keyboard' }));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.code).toBe('brave_error');
    expect(JSON.stringify(body)).not.toContain('search-key');
    expect(JSON.stringify(body)).not.toContain('admin-key');
  });
});
