'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Copy, Globe } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { GlassPanel } from '@/components/ui/GlassPanel';

export interface CrawlQuotaView {
  limit: number;
  used: number;
  remaining: number;
  resetAt: string;
  instanceLimit: number;
  instanceUsed: number;
  instanceRemaining: number;
}

interface Crawl4AIApiCardProps {
  baseUrl: string;
  crawlQuota: CrawlQuotaView;
  resetLabel: string;
}

export function Crawl4AIApiCard({ baseUrl, crawlQuota, resetLabel }: Crawl4AIApiCardProps) {
  const [copied, setCopied] = useState(false);
  const percent = Math.min(
    100,
    Math.round((crawlQuota.used / Math.max(1, crawlQuota.limit)) * 100)
  );

  async function copyEndpoint() {
    try {
      await navigator.clipboard.writeText(`${baseUrl}/api/v1/crawl`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // The endpoint is visible, so the user can select it by hand.
    }
  }

  return (
    <GlassPanel>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Globe className="text-accent h-4 w-4" aria-hidden />
          Crawl4AI API
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-xs leading-relaxed">
          Try to read a public product page through the shared Crawl4AI crawler. The API reads a
          URL; it does not search by product name.{' '}
          <a href="#personal-api-tokens" className="text-accent underline-offset-2 hover:underline">
            Create a personal API token below
          </a>
          ; it also works with the rest of the personal API.
        </p>

        <div className="border-warning/25 bg-warning/[0.03] rounded-lg border p-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="text-warning mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p className="text-muted-foreground text-xs leading-relaxed">
              Some sites block automated reads. The API returns an error for those pages. Try
              another URL or add the product by hand.
            </p>
          </div>
        </div>

        <p className="text-muted-foreground text-xs leading-relaxed">
          Each account gets {crawlQuota.limit.toLocaleString()} requests per UTC day. The shared
          crawler also has a {crawlQuota.instanceLimit.toLocaleString()}-request daily safety cap
          across all accounts. Each accepted crawl counts, even if the page read fails.
        </p>

        <div className="flex flex-col gap-1.5">
          <span className="text-foreground text-xs font-medium">Endpoint</span>
          <div className="flex flex-wrap items-center gap-2">
            <code className="border-border bg-background min-w-0 flex-1 overflow-x-auto rounded border px-2 py-1.5 text-[11px]">
              {baseUrl}/api/v1/crawl
            </code>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={copyEndpoint}
              className="gap-1.5"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden />
              )}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>

        <pre
          tabIndex={0}
          aria-label="Curl example"
          className="border-border bg-background overflow-x-auto rounded-md border p-3 text-[11px]"
        >
          <code>{`curl -X POST "${baseUrl}/api/v1/crawl" \\
  -H "Authorization: Bearer dl_…" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://example.com/product"}'`}</code>
        </pre>

        <div className="flex flex-col gap-2">
          <div className="text-muted-foreground flex items-center justify-between text-xs">
            <span>Your requests today</span>
            <span>
              {crawlQuota.used.toLocaleString()} / {crawlQuota.limit.toLocaleString()}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={crawlQuota.limit}
            aria-valuenow={crawlQuota.used}
            aria-label="Crawl4AI API usage today"
            className="bg-surface h-2 overflow-hidden rounded-full"
          >
            <div className="bg-accent h-full" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-muted-foreground text-[11px]">
            {crawlQuota.remaining.toLocaleString()} requests left. Resets at 00:00 UTC ({resetLabel}
            ).
          </p>
          <p className="text-muted-foreground text-[11px]">
            Shared crawler: {crawlQuota.instanceUsed.toLocaleString()} /{' '}
            {crawlQuota.instanceLimit.toLocaleString()} requests today (
            {crawlQuota.instanceRemaining.toLocaleString()} left).
          </p>
        </div>
      </CardContent>
    </GlassPanel>
  );
}
