import { headers } from 'next/headers';

/** Request metadata used for sessions, audit logs and rate-limit keys. */
export interface RequestContext {
  ipAddress: string;
  userAgent?: string;
}

interface HeaderSource {
  get(name: string): string | null;
}

/**
 * Trust the first `x-forwarded-for` hop, then `x-real-ip`. This matches the
 * existing deployment assumption of a single reverse proxy in front of the app.
 */
function contextFrom(headerSource: HeaderSource): RequestContext {
  const ipAddress =
    headerSource.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headerSource.get('x-real-ip') ||
    'unknown';

  return {
    ipAddress,
    userAgent: headerSource.get('user-agent') ?? undefined,
  };
}

export async function getRequestContext(): Promise<RequestContext> {
  return contextFrom(await headers());
}

/** Request metadata from a route handler's `Request` object. */
export function requestContextFrom(request: Request): RequestContext {
  return contextFrom(request.headers);
}
