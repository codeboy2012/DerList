import type { Metadata } from 'next';
import { getCrawlQuota } from '@/lib/api/crawl-quota';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { parseWebhookEvents } from '@/lib/webhooks';
import { ApiAccessManager } from './ApiAccessManager';

export const metadata: Metadata = {
  title: `API & webhooks — ${siteConfig.name}`,
};

export default async function ApiSettingsPage() {
  const user = await requireUser();

  const [tokens, webhooks, crawlQuota] = await Promise.all([
    prisma.apiToken.findMany({
      where: { userId: user.id, revokedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, tokenPrefix: true, createdAt: true, lastUsedAt: true },
    }),
    prisma.webhook.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        url: true,
        events: true,
        active: true,
        lastDeliveryAt: true,
        lastError: true,
      },
    }),
    getCrawlQuota(user.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">API & webhooks</h1>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-relaxed">
          Read your own collections from a script, or send DerList events to another service. Tokens
          and webhooks belong to your account only.
        </p>
      </div>

      <ApiAccessManager
        baseUrl={siteConfig.url.replace(/\/$/, '')}
        initialTokens={tokens.map((token) => ({
          ...token,
          createdAt: token.createdAt.toISOString(),
          lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
        }))}
        initialWebhooks={webhooks.map((hook) => ({
          ...hook,
          events: parseWebhookEvents(hook.events),
          lastDeliveryAt: hook.lastDeliveryAt?.toISOString() ?? null,
        }))}
        crawlQuota={{
          limit: crawlQuota.limit,
          used: crawlQuota.used,
          remaining: crawlQuota.remaining,
          resetAt: crawlQuota.resetAt.toISOString(),
          instanceLimit: crawlQuota.instanceLimit,
          instanceUsed: crawlQuota.instanceUsed,
          instanceRemaining: crawlQuota.instanceRemaining,
        }}
      />
    </div>
  );
}
