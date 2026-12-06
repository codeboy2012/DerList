import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getProviderManager } from '@/lib/providers';
import type { BraveSearchProvider } from '@/lib/providers/search/brave';
import { checkRateLimit } from '@/lib/security/rate-limit';

/**
 * GET /api/products/suggest?q=<query>
 *
 * Brave suggestions for the Product Lookup search field. Suggestions are
 * best-effort: no provider, a non-Brave provider, or a Brave error all return
 * an empty list so typing and searching continue normally.
 */

const NO_STORE = { 'Cache-Control': 'private, no-store' } as const;

function response(suggestions: string[], success = true, status = 200) {
  return NextResponse.json({ success, suggestions }, { status, headers: NO_STORE });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return response([], false, 401);

  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (query.length < 2 || query.length > 120) return response([]);

  const rate = checkRateLimit(`products:suggest:${user.id}`, 60, 60_000);
  if (!rate.allowed) return response([]);

  let provider: Awaited<ReturnType<ReturnType<typeof getProviderManager>['getSearchProvider']>>;
  try {
    provider = await getProviderManager().getSearchProvider(user.id);
  } catch {
    return response([], false);
  }

  if (!provider || provider.id !== 'brave') return response([]);

  try {
    const suggestions = await (provider as BraveSearchProvider).suggestions(query, { count: 6 });
    const normalized = [
      ...new Set(
        suggestions
          .map((suggestion) => suggestion.query.trim())
          .filter((suggestion) => suggestion.length > 0)
      ),
    ].slice(0, 6);

    return response(normalized);
  } catch {
    return response([], false);
  }
}
