/**
 * /api/crawl4ai/key — the signed-in account's Crawl4AI API key.
 *
 * GET reveals the key (the owner is asking for it after authentication);
 * POST sets one up for accounts created before keys existed, or rotates it on
 * request. Responses are private and never cached.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getUserCrawl4AIKey, issueCrawl4AIKey } from '@/lib/products/crawl4ai-account-key';

const NO_STORE = { 'Cache-Control': 'private, no-store' } as const;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail('Unauthorized', 401);

  const stored = await getUserCrawl4AIKey(user.id);
  if (!stored) return NextResponse.json({ hasKey: false }, { headers: NO_STORE });

  return NextResponse.json(
    {
      hasKey: true,
      key: stored.key,
      prefix: stored.prefix,
      createdAt: stored.createdAt.toISOString(),
    },
    { headers: NO_STORE }
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail('Unauthorized', 401);

  const body = (await request.json().catch(() => null)) as { regenerate?: unknown } | null;
  const regenerate = body?.regenerate === true;

  try {
    if (!regenerate) {
      const existing = await getUserCrawl4AIKey(user.id);
      if (existing) {
        return NextResponse.json(
          {
            hasKey: true,
            key: existing.key,
            prefix: existing.prefix,
            createdAt: existing.createdAt.toISOString(),
          },
          { headers: NO_STORE }
        );
      }
    }

    const issued = await issueCrawl4AIKey(user.id);
    return NextResponse.json(
      {
        hasKey: true,
        key: issued.key,
        prefix: issued.prefix,
        createdAt: issued.createdAt.toISOString(),
      },
      { headers: NO_STORE }
    );
  } catch {
    return fail('The Crawl4AI API key could not be created.', 500);
  }
}
