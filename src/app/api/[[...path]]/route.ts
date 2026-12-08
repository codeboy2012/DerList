/**
 * Catch-all for API paths that no route handler claims.
 *
 * Without this handler, two- and three-segment `/api/...` paths fall through to
 * the public wishlist pages (`/[username]/[wishlist]` and
 * `/[username]/[wishlist]/[item]`). Those pages stream the HTML not-found UI
 * with a 200 status, which makes removed endpoints look alive to API clients.
 * Anything under `/api` that is not a real route must answer with JSON.
 */

import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function notFound() {
  return NextResponse.json(
    { success: false, error: 'Not found.', code: 'not_found' },
    { status: 404, headers: { 'Cache-Control': 'no-store' } }
  );
}

export function GET() {
  return notFound();
}

export function HEAD() {
  return notFound();
}

export function POST() {
  return notFound();
}

export function PUT() {
  return notFound();
}

export function PATCH() {
  return notFound();
}

export function DELETE() {
  return notFound();
}

export function OPTIONS() {
  return notFound();
}
