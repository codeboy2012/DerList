import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth/constants';
import { hasPublicWishlist, hasPublicWishlistItem } from '@/lib/wishlists/public';

/** Top-level segments reserved for app routes/assets, not public usernames. */
const RESERVED_FIRST_SEGMENTS = new Set([
  'about',
  'admin',
  'api',
  'auth',
  'changelog',
  'contact',
  'dashboard',
  'features',
  'forbidden',
  'forgot-password',
  'icons',
  'invite',
  'login',
  'open-source',
  'products',
  'register',
  'reset-password',
  'roadmap',
  'security',
  'settings',
  'status',
  'uploads',
  'verify-email',
  'wishlists',
  '_next',
]);

function decodePathSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/**
 * Route protection proxy (formerly middleware).
 *
 * For protected routes this is only a fast cookie-presence check. The actual
 * session validation (DB lookup, expiry, disabled user) still happens in the
 * Server Component via `requireUser()` or `requireAdmin()`.
 *
 * Public wishlist and item URLs also need an existence check here: the root
 * loading boundary starts a 200 stream before the page can throw `notFound()`.
 * Item URLs are checked through their list, so an item ID alone never exposes
 * an item from another (or private) wishlist.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check for session cookie presence
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);
  const hasSession = !!sessionCookie?.value;

  // ── Redirect authenticated users from public pages to dashboard ──
  if (pathname === '/' && hasSession) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // ── Protected admin routes ──
  if (pathname.startsWith('/admin')) {
    if (!hasSession) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // ── Protected user routes (dashboard + wishlists + settings + products) ──
  if (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/wishlists') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/products')
  ) {
    if (!hasSession) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // ── Redirect authenticated users away from login ──
  if (pathname === '/login' && hasSession) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // ── Public wishlist URLs ──
  // The page is streamed (root loading.tsx creates a Suspense boundary), so
  // notFound() inside it cannot change the status once the shell is sent.
  // Resolve the collection here first and rewrite misses to the 404 UI.
  const segments = pathname.split('/').filter(Boolean);
  const isPublicPagePath =
    (segments.length === 2 || segments.length === 3) &&
    !RESERVED_FIRST_SEGMENTS.has(segments[0]) &&
    !segments.slice(1).some((segment) => segment.includes('.'));

  if (isPublicPagePath) {
    const [rawUsername, rawWishlist, rawItem] = segments;
    const username = decodePathSegment(rawUsername);
    const wishlist = decodePathSegment(rawWishlist);
    const item = rawItem === undefined ? undefined : decodePathSegment(rawItem);

    const exists =
      username && wishlist && item !== null
        ? item === undefined
          ? await hasPublicWishlist(username, wishlist)
          : await hasPublicWishlistItem(username, wishlist, item)
        : false;

    if (!exists) {
      return NextResponse.rewrite(new URL('/_not-found', request.url), { status: 404 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/admin/:path*',
    '/dashboard/:path*',
    '/wishlists/:path*',
    '/settings/:path*',
    '/products/:path*',
    '/login',
    '/:username/:wishlist',
    '/:username/:wishlist/:item',
  ],
};
