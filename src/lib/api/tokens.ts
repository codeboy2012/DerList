import { createHash, randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma';

/**
 * Personal API tokens.
 *
 * The raw token is shown once, when it is created. Only a SHA-256 hash is
 * stored, so a database read cannot recover a usable token.
 */

const TOKEN_PREFIX = 'dl_';
const TOKEN_BYTES = 24; // 48 hex characters after the prefix.

export function hashApiToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateApiToken(): string {
  return `${TOKEN_PREFIX}${randomBytes(TOKEN_BYTES).toString('hex')}`;
}

/** First characters shown in the settings list. Never enough to reuse. */
export function apiTokenDisplayPrefix(token: string): string {
  return `${token.slice(0, TOKEN_PREFIX.length + 6)}…`;
}

export interface ApiUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: string;
  createdAt: Date;
}

/**
 * Authenticate a bearer token from the Authorization header.
 *
 * Returns null for a missing, malformed, revoked or disabled-account token.
 * The last-used timestamp is best effort and must not break a request.
 */
export async function authenticateApiRequest(request: Request): Promise<ApiUser | null> {
  const header = request.headers.get('authorization');
  if (!header) return null;

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1]?.trim();
  if (!token || !token.startsWith(TOKEN_PREFIX)) return null;

  const record = await prisma.apiToken.findUnique({
    where: { tokenHash: hashApiToken(token) },
    select: {
      id: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          role: true,
          createdAt: true,
          disabled: true,
        },
      },
    },
  });

  if (!record || record.revokedAt || record.user.disabled) return null;

  prisma.apiToken
    .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {
      /* Usage tracking is not worth failing a request. */
    });

  return {
    id: record.user.id,
    username: record.user.username,
    displayName: record.user.displayName,
    email: record.user.email,
    role: record.user.role,
    createdAt: record.user.createdAt,
  };
}

export function unauthorizedResponse(): Response {
  return Response.json(
    { error: 'Send a valid personal API token in the Authorization header.' },
    {
      status: 401,
      headers: {
        'WWW-Authenticate': 'Bearer realm="DerList"',
        'Cache-Control': 'no-store',
      },
    }
  );
}

export function apiJson(
  data: unknown,
  status = 200,
  headers: Record<string, string> = {}
): Response {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}
