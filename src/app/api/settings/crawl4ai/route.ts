/**
 * PUT /api/settings/crawl4ai — choose the instance-wide crawler provider.
 *
 * The crawler is deployment infrastructure: only the instance owner may point
 * it at a self-hosted server or switch to Crawl4AI Cloud. The API key is
 * encrypted before it is stored and is never returned to the browser.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import {
  CRAWL4AI_CLOUD_URL,
  loadCrawlerSettings,
  normalizeCrawlerUrl,
  resolveCrawlerConnection,
  saveCrawlerSettings,
} from '@/lib/products/crawl4ai-settings';

const NO_STORE = { 'Cache-Control': 'private, no-store' } as const;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail('Unauthorized', 401);
  if (user.role !== 'OWNER') {
    return fail('Only the instance owner can change the crawler provider.', 403);
  }

  const body = (await request.json().catch(() => null)) as {
    provider?: unknown;
    selfHostedUrl?: unknown;
    apiKey?: unknown;
  } | null;

  const provider =
    body?.provider === 'cloud' ? 'cloud' : body?.provider === 'self-hosted' ? 'self-hosted' : null;
  if (!provider) return fail('Choose the self-hosted server or Crawl4AI Cloud.', 400);

  const rawUrl = typeof body?.selfHostedUrl === 'string' ? body.selfHostedUrl : '';
  const selfHostedUrl = provider === 'self-hosted' ? normalizeCrawlerUrl(rawUrl) : null;
  if (provider === 'self-hosted' && !selfHostedUrl) {
    return fail('Enter a valid http(s) URL for the self-hosted Crawl4AI server.', 400);
  }

  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  if (apiKey.length > 512) return fail('That API key is too long.', 400);

  const existing = await loadCrawlerSettings();
  if (provider === 'cloud' && !apiKey && !existing?.cloudApiKey) {
    return fail('Crawl4AI Cloud needs an API key.', 400);
  }

  try {
    const saved = await saveCrawlerSettings({ provider, selfHostedUrl, apiKey: apiKey || null });
    const connection = resolveCrawlerConnection(saved);
    return NextResponse.json(
      {
        success: true,
        provider: saved.provider,
        selfHostedUrl: saved.selfHostedUrl,
        hasSelfHostedApiKey:
          saved.provider === 'self-hosted'
            ? Boolean(connection?.apiKey)
            : Boolean(saved.selfHostedApiKey),
        hasCloudApiKey: Boolean(saved.cloudApiKey),
        cloudUrl: CRAWL4AI_CLOUD_URL,
      },
      { headers: NO_STORE }
    );
  } catch {
    return fail('The crawler setting could not be saved.', 500);
  }
}
