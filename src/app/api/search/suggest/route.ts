import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getProviderManager } from '@/lib/providers';
import type { BraveSearchProvider } from '@/lib/providers/search/brave';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/search/suggest?q=<query>
 *
 * Live query suggestions from the configured web-search provider. Failures are
 * silent in the UI, so this route keeps its response small and never exposes
 * provider credentials.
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

  const rate = checkRateLimit(`search:suggest:${user.id}`, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ success: true, suggestions: [] });
  }

  const providers = await getProviderManager()
    .getSearchProviders(user.id)
    .catch(() => []);
  const provider = providers.find((entry) => entry.id === 'brave') as
    BraveSearchProvider | undefined;
  if (!provider) {
    return NextResponse.json({ success: true, suggestions: [] });
  }

  try {
    const suggestions = await provider.suggestions(query, { count: 6 });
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
