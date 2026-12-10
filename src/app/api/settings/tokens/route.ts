import { apiTokenDisplayPrefix, generateApiToken, hashApiToken } from '@/lib/api/tokens';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

function noStore(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return noStore({ error: 'Not authenticated.' }, 401);

  const tokens = await prisma.apiToken.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, tokenPrefix: true, createdAt: true, lastUsedAt: true },
  });

  return noStore({ tokens });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return noStore({ error: 'Not authenticated.' }, 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return noStore({ error: 'Send a JSON body.' }, 400);
  }

  const name =
    typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 60) : 'API token';

  const count = await prisma.apiToken.count({
    where: { userId: user.id, revokedAt: null },
  });
  if (count >= 20) {
    return noStore({ error: 'You already have 20 active tokens. Revoke one first.' }, 400);
  }

  const token = generateApiToken();
  const record = await prisma.apiToken.create({
    data: {
      userId: user.id,
      name,
      tokenHash: hashApiToken(token),
      tokenPrefix: apiTokenDisplayPrefix(token),
    },
    select: { id: true, name: true, tokenPrefix: true, createdAt: true },
  });

  // The raw token is returned here once and never stored in plain text.
  return noStore({ token, item: record }, 201);
}
