/**
 * POST /api/crawl4ai/verify — validate a Crawl4AI API key.
 *
 * Called by the shared self-hosted crawler (server to server) so a publicly
 * reachable crawler accepts only active DerList accounts. It never returns
 * account details, only validity, and is rate limited per client address.
 */

import { NextResponse } from 'next/server';
import { verifyCrawl4AIKey } from '@/lib/products/crawl4ai-account-key';
import { checkRateLimit } from '@/lib/security/rate-limit';

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip') || 'unknown';
}

function unauthorized() {
  return NextResponse.json({ valid: false }, { status: 401, headers: NO_STORE });
}

export async function POST(request: Request) {
  const limit = checkRateLimit(`crawl4ai-verify:${clientIp(request)}`, 120, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { valid: false, error: 'Too many verification requests.' },
      {
        status: 429,
        headers: { ...NO_STORE, 'Retry-After': String(limit.retryAfterSeconds) },
      }
    );
  }

  const header = request.headers.get('authorization') ?? '';
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
  const key = bearer || (typeof body?.key === 'string' ? body.key.trim() : '');

  if (!key) return unauthorized();

  const verified = await verifyCrawl4AIKey(key);
  if (!verified) return unauthorized();

  return NextResponse.json({ valid: true }, { headers: NO_STORE });
}
