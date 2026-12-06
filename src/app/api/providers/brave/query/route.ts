/**
 * POST /api/providers/brave/query
 *
 * Server-side console for the full Brave Search API surface. The browser sends
 * a mode and a short query; DerList resolves the signed-in user's Brave
 * configuration, calls Brave, and returns normalized data. The subscription
 * token and admin key never leave the server.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { isProviderGloballyEnabled } from '@/lib/providers/global-policy';
import { createBraveSearchProvider } from '@/lib/providers/search/brave';
import { ProviderRepository } from '@/lib/repositories';
import { checkRateLimit } from '@/lib/security/rate-limit';

const MODES = [
  'web',
  'images',
  'answers',
  'context',
  'suggestions',
  'spellcheck',
  'rich',
  'local',
  'usage',
] as const;

type Mode = (typeof MODES)[number];

const NOT_CONFIGURED =
  'Brave Search is not connected. Add it in Settings → Providers before using the Brave console.';

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  let body: {
    mode?: string;
    query?: string;
    options?: Record<string, unknown>;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON.' }, { status: 400 });
  }

  const mode = MODES.includes(body.mode as Mode) ? (body.mode as Mode) : null;
  if (!mode) {
    return NextResponse.json({ success: false, error: 'Unknown Brave mode.' }, { status: 400 });
  }

  const query = cleanString(body.query, mode === 'context' ? 600 : 400);
  if (mode !== 'usage' && query.length === 0) {
    return NextResponse.json({ success: false, error: 'Enter a query.' }, { status: 400 });
  }

  const rate = checkRateLimit(`brave:query:${user.id}`, mode === 'usage' ? 10 : 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: 'Too many Brave requests. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  if (!(await isProviderGloballyEnabled('brave'))) {
    return NextResponse.json(
      {
        success: false,
        code: 'provider_disabled',
        error: 'Brave Search is disabled by the instance administrator.',
      },
      { status: 403 }
    );
  }

  const configs = await ProviderRepository.listByCategory(user.id, 'SHOPPING_SEARCH');
  const config = configs.find((candidate) => candidate.providerId === 'brave');
  if (!config) {
    return NextResponse.json(
      { success: false, code: 'not_configured', error: NOT_CONFIGURED },
      { status: 400 }
    );
  }

  const provider = createBraveSearchProvider(config.config);
  if (!provider) {
    return NextResponse.json(
      { success: false, code: 'not_configured', error: NOT_CONFIGURED },
      { status: 400 }
    );
  }

  const options = body.options ?? {};
  const started = Date.now();

  try {
    let data: unknown;

    switch (mode) {
      case 'web': {
        const detailed = await provider.webSearchDetailed(query, {
          count: intOption(options.count, 8, 1, 20),
          country: stringOption(options.country, 2),
          freshness: stringOption(options.freshness, 40),
          extraSnippets: boolOption(options.extraSnippets, true),
          safesearch: safeSearchOption(options.safesearch),
        });
        data = detailed;
        break;
      }

      case 'images': {
        data = await provider.imageSearch(query, {
          count: intOption(options.count, 12, 1, 50),
          country: stringOption(options.country, 2),
          safesearch: safeSearchOption(options.safesearch),
        });
        break;
      }

      case 'answers': {
        data = await provider.answers(query, {
          model: options.model === 'brave' ? 'brave' : 'brave-pro',
          enableCitations: false,
        });
        break;
      }

      case 'context': {
        data = await provider.llmContext(query, {
          maximumNumberOfUrls: intOption(options.maximumNumberOfUrls, 10, 1, 50),
          maximumNumberOfTokens: intOption(options.maximumNumberOfTokens, 8192, 1024, 32768),
          maximumNumberOfTokensPerUrl: intOption(
            options.maximumNumberOfTokensPerUrl,
            4096,
            512,
            8192
          ),
          contextThresholdMode: contextModeOption(options.contextThresholdMode),
          country: stringOption(options.country, 2),
          enableSourceMetadata: true,
        });
        break;
      }

      case 'suggestions': {
        data = await provider.suggestions(query, {
          count: intOption(options.count, 8, 1, 20),
          country: stringOption(options.country, 2),
        });
        break;
      }

      case 'spellcheck': {
        data = await provider.spellCheck(query, {
          country: stringOption(options.country, 2),
        });
        break;
      }

      case 'rich': {
        const results = await provider.richSearchForQuery(query);
        data = {
          results,
          message: results.length
            ? null
            : 'Brave did not return a rich result for that query. Try a weather, stock, currency, sports, or calculator query.',
        };
        break;
      }

      case 'local': {
        const web = await provider.webSearchDetailed(query, {
          count: 10,
          resultFilter: 'locations',
          extraSnippets: true,
        });
        if (web.locationIds.length === 0) {
          data = {
            locationIds: [],
            results: [],
            webResults: web.results.slice(0, 5),
            message: 'No local places were returned for that query.',
          };
          break;
        }

        const [pois, descriptions] = await Promise.all([
          provider.localPois(web.locationIds, { units: 'metric' }),
          provider.poiDescriptions(web.locationIds).catch((): Record<string, string> => ({})),
        ]);
        data = {
          locationIds: web.locationIds,
          results: pois.map((poi) => ({
            ...poi,
            descriptionGenerated: descriptions[poi.id] ?? null,
          })),
          webResults: web.results.slice(0, 5),
          message: null,
        };
        break;
      }

      case 'usage': {
        data = await provider.usage({
          startingAt: usageDate(options.startingAt, 7),
          endingAt: usageDate(options.endingAt, 0),
          bucketWidth: bucketOption(options.bucketWidth),
          groupBy: ['endpoint'],
          limit: intOption(options.limit, 31, 1, 168),
        });
        break;
      }
    }

    return NextResponse.json(
      { success: true, mode, data, tookMs: Date.now() - started },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Brave Search could not complete.';
    const status = /\(429\)/.test(message) ? 429 : 502;
    return NextResponse.json(
      { success: false, code: 'brave_error', error: message },
      { status, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}

function cleanString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function stringOption(value: unknown, max: number): string | undefined {
  const cleaned = cleanString(value, max);
  return cleaned || undefined;
}

function intOption(value: unknown, fallback: number, min: number, max: number): number {
  const parsed =
    typeof value === 'number' ? value : Number.parseInt(String(value ?? '').trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function boolOption(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function safeSearchOption(value: unknown): 'off' | 'moderate' | 'strict' | undefined {
  return value === 'off' || value === 'moderate' || value === 'strict' ? value : undefined;
}

function contextModeOption(
  value: unknown
): 'disabled' | 'strict' | 'lenient' | 'balanced' | undefined {
  return value === 'disabled' || value === 'strict' || value === 'lenient' || value === 'balanced'
    ? value
    : undefined;
}

function bucketOption(value: unknown): '1h' | '1d' | '1mo' {
  return value === '1h' || value === '1mo' ? value : '1d';
}

/** Return an ISO date string, defaulting to N days ago (or now when N is 0). */
function usageDate(value: unknown, daysAgo: number): string {
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    if (Number.isFinite(parsed.getTime())) return parsed.toISOString();
  }
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}
