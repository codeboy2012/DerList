import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getProviderManager } from '@/lib/providers';
import type { BraveSearchProvider } from '@/lib/providers/search/brave';
import {
  getSearchOSEndpoint,
  isSearchOSConfigured,
  parseSearchOSSuggestions,
} from '@/lib/searchos';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/searchos/suggest?q=<query>
 *
 * Live query suggestions from the SearchOS gateway. Failures are silent in the
 * UI, so this route keeps its response small and never exposes the gateway.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, suggestions: [] }, { status: 401 });
  }

  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (query.length < 2 || query.length > 120) {
    return NextResponse.json({ success: true, suggestions: [] });
  }

  const rate = checkRateLimit(`searchos:suggest:${user.id}`, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ success: true, suggestions: [] });
  }

  if (!isSearchOSConfigured()) {
    return providerSuggestions(user.id, query);
  }

  const endpoint = getSearchOSEndpoint('/v1/suggest');
  if (!endpoint) {
    return NextResponse.json({ success: false, suggestions: [], code: 'not_configured' });
  }

  let target: URL;
  try {
    target = new URL(endpoint);
  } catch {
    return NextResponse.json({ success: false, suggestions: [], code: 'not_configured' });
  }

  target.searchParams.set('q', query);
  target.searchParams.set('limit', '6');

  const headers: Record<string, string> = { Accept: 'application/json' };
  const apiKey = process.env.SEARCHOS_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  try {
    const response = await fetch(target, {
      headers,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      return NextResponse.json({ success: false, suggestions: [] });
    }

    const payload = (await response.json().catch(() => null)) as unknown;
    return NextResponse.json(
      { success: true, suggestions: parseSearchOSSuggestions(payload) },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json({ success: false, suggestions: [] });
  }
}

/** Brave suggestions are the default when no SearchOS gateway is configured. */
async function providerSuggestions(userId: string, query: string) {
  const provider = await getProviderManager()
    .getSearchProvider(userId)
    .catch(() => null);
  if (!provider || provider.id !== 'brave') {
    return NextResponse.json({ success: true, suggestions: [] });
  }

  try {
    const suggestions = await (provider as BraveSearchProvider).suggestions(query, { count: 6 });
    const normalized = [
      ...new Set(
        suggestions
          .map((suggestion) => suggestion.query.trim())
          .filter((suggestion) => suggestion.length > 0)
      ),
    ].slice(0, 6);
    return NextResponse.json(
      {
        success: true,
        suggestions: normalized,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json({ success: false, suggestions: [] });
  }
}
