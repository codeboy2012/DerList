'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, Copy, Globe2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

interface PublicLinkCardProps {
  wishlistId: string;
  publicUrl: string;
  isPublic: boolean;
  archived: boolean;
}

export function PublicLinkCard({ wishlistId, publicUrl, isPublic, archived }: PublicLinkCardProps) {
  const [copied, setCopied] = useState(false);
  const live = isPublic && !archived;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be blocked; the URL stays selectable in the field.
    }
  };

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Globe2 className="text-accent h-4 w-4" aria-hidden />
          Public link
        </CardTitle>
        <CardDescription>
          {live
            ? 'Anyone with this link can open the list. They do not need a DerList account.'
            : archived
              ? 'This list is archived, so its public link is offline. Unarchive it to share it again.'
              : 'This list is private. Change its visibility to Public to get a link anyone can open.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {live ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              readOnly
              value={publicUrl}
              aria-label="Public wishlist URL"
              className="font-mono text-xs"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button type="button" variant="secondary" onClick={copy} className="shrink-0 gap-2">
              {copied ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <Copy className="h-4 w-4" aria-hidden />
              )}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        ) : (
          <Button asChild variant="secondary" size="sm">
            <Link href={`/wishlists/${wishlistId}/edit`}>Change visibility</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
