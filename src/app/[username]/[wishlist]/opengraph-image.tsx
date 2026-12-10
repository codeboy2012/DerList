import { ImageResponse } from 'next/og';
import type { ReactNode } from 'react';
import { siteConfig } from '@/lib/site-config';
import { getPublicWishlist } from '@/lib/wishlists/public';

/**
 * Link preview for a public wishlist.
 *
 * The image route is reachable by URL even for a private list, so the lookup
 * goes through the public query (PUBLIC and not archived only). Anything else
 * gets a generic DerList card with no list data.
 */

export const alt = 'DerList public wishlist preview';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: '64px',
        background: 'linear-gradient(135deg, #131a33 0%, #08060f 58%)',
        color: '#f5f7ff',
        position: 'relative',
      }}
    >
      {children}
    </div>
  );
}

function Brand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '44px',
          height: '44px',
          borderRadius: '12px',
          background: '#5e7cff',
          color: '#ffffff',
          fontSize: '26px',
          fontWeight: 700,
        }}
      >
        D
      </div>
      <div style={{ display: 'flex', fontSize: '28px', fontWeight: 700, letterSpacing: '-0.02em' }}>
        {siteConfig.name}
      </div>
    </div>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '8px 14px',
        border: '1px solid rgba(94, 124, 255, 0.35)',
        borderRadius: '999px',
        background: 'rgba(94, 124, 255, 0.08)',
        color: '#a9b9ff',
        fontSize: '15px',
        letterSpacing: '0.18em',
      }}
    >
      {label}
    </div>
  );
}

function GenericCard() {
  return (
    <Frame>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Brand />
        <Badge label="Public wishlists" />
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          flex: 1,
          gap: '18px',
          paddingTop: '32px',
        }}
      >
        <div
          style={{ display: 'flex', fontSize: '68px', fontWeight: 700, letterSpacing: '-0.03em' }}
        >
          {siteConfig.tagline}
        </div>
        <div style={{ display: 'flex', fontSize: '26px', color: '#9aa4bd', maxWidth: '820px' }}>
          Private lists stay private. Published lists open read-only, without an account.
        </div>
      </div>
      <div style={{ display: 'flex', fontSize: '20px', color: '#6f7a95' }}>
        {siteConfig.url.replace(/^https?:\/\//, '')}
      </div>
    </Frame>
  );
}

export default async function Image({
  params,
}: {
  params: Promise<{ username: string; wishlist: string }>;
}) {
  const { username, wishlist: identifier } = await params;
  const wishlist = await getPublicWishlist(username, identifier);

  if (!wishlist) {
    return new ImageResponse(<GenericCard />, { ...size });
  }

  const itemCount = wishlist.items.length;
  const itemLabel = `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`;

  return new ImageResponse(
    <Frame>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Brand />
        <Badge label="Public wishlist" />
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          flex: 1,
          gap: '20px',
          paddingTop: '32px',
          paddingBottom: '24px',
        }}
      >
        <div
          style={{
            display: 'flex',
            fontSize: '66px',
            lineHeight: 1.05,
            fontWeight: 700,
            letterSpacing: '-0.03em',
            maxWidth: '1000px',
          }}
        >
          {truncate(`${wishlist.icon ? `${wishlist.icon} ` : ''}${wishlist.title}`, 80)}
        </div>
        {wishlist.description ? (
          <div
            style={{
              display: 'flex',
              fontSize: '24px',
              color: '#9aa4bd',
              maxWidth: '880px',
              lineHeight: 1.35,
            }}
          >
            {truncate(wishlist.description, 130)}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTop: '1px solid rgba(255,255,255,0.1)',
          paddingTop: '22px',
          fontSize: '21px',
          color: '#9aa4bd',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '42px',
              height: '42px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.18)',
              background: 'rgba(255,255,255,0.04)',
              color: '#f5f7ff',
              fontSize: '18px',
              fontWeight: 700,
            }}
          >
            {wishlist.owner.displayName.trim().charAt(0).toUpperCase() || 'D'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', color: '#f5f7ff', fontWeight: 600 }}>
              {truncate(wishlist.owner.displayName, 40)}
            </div>
            <div style={{ display: 'flex', fontSize: '17px' }}>@{wishlist.owner.username}</div>
          </div>
        </div>
        <div style={{ display: 'flex', color: '#a9b9ff', fontWeight: 600 }}>{itemLabel}</div>
      </div>
    </Frame>,
    { ...size }
  );
}
