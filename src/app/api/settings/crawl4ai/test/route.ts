/**
 * POST /api/settings/crawl4ai/test — Probe the configured Crawl4AI crawler.
 *
 * Returns configuration state, mode and reachability only. The API key and the
 * configured crawler URL are never included in the response.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { checkCrawl4AIHealth } from '@/lib/products/crawl4ai';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' } as const;

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rate = checkRateLimit(`crawl4ai:test:${user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many crawler checks. Try again shortly.' },
      { status: 429, headers: { ...NO_STORE, 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  try {
    const health = await checkCrawl4AIHealth();
    return NextResponse.json({ success: true, ...health }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { success: false, error: 'The crawler check could not run.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
