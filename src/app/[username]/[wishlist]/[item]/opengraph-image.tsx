import { ImageResponse } from 'next/og';
import { siteConfig } from '@/lib/site-config';
import { getPublicWishlistItem } from '@/lib/wishlists/public';

/**
 * Link preview for one public wishlist item.
 *
 * The public item query is scoped to a PUBLIC, non-archived list. A private or
 * unknown item gets a generic card so the image never confirms that it exists.
 */

export const alt = 'DerList public wishlist item preview';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function GenericCard() {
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
      }}
    >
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
        <div style={{ display: 'flex', fontSize: '28px', fontWeight: 700 }}>{siteConfig.name}</div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          flex: 1,
          gap: '18px',
        }}
      >
        <div style={{ display: 'flex', fontSize: '68px', fontWeight: 700 }}>
          {siteConfig.tagline}
        </div>
        <div style={{ display: 'flex', fontSize: '26px', color: '#9aa4bd', maxWidth: '820px' }}>
          Private lists stay private. Published lists open read-only, without an account.
        </div>
      </div>
      <div style={{ display: 'flex', fontSize: '20px', color: '#6f7a95' }}>
        {siteConfig.url.replace(/^https?:\/\//, '')}
      </div>
    </div>
  );
}

export default async function Image({
  params,
}: {
  params: Promise<{ username: string; wishlist: string; item: string }>;
}) {
  const { username, wishlist: identifier, item: itemId } = await params;
  const item = await getPublicWishlistItem(username, identifier, itemId);

  if (!item) {
    return new ImageResponse(<GenericCard />, { ...size });
  }

  const price =
    item.currentPrice != null && Number.isFinite(Number(item.currentPrice))
      ? `${Number(item.currentPrice).toFixed(2)} ${item.currency}`
      : null;

  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: '64px',
        background: 'linear-gradient(135deg, #131a33 0%, #08060f 58%)',
        color: '#f5f7ff',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
          <div style={{ display: 'flex', fontSize: '28px', fontWeight: 700 }}>
            {siteConfig.name}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            padding: '8px 14px',
            border: '1px solid rgba(94, 124, 255, 0.35)',
            borderRadius: '999px',
            background: 'rgba(94, 124, 255, 0.08)',
            color: '#a9b9ff',
            fontSize: '15px',
            letterSpacing: '0.18em',
          }}
        >
          Public item
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          flex: 1,
          gap: '18px',
          paddingTop: '30px',
          paddingBottom: '24px',
        }}
      >
        <div
          style={{
            display: 'flex',
            fontSize: '62px',
            lineHeight: 1.05,
            fontWeight: 700,
            letterSpacing: '-0.03em',
            maxWidth: '1000px',
          }}
        >
          {truncate(item.title, 78)}
        </div>
        {price ? (
          <div style={{ display: 'flex', fontSize: '38px', fontWeight: 700, color: '#a9b9ff' }}>
            {price}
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
        <div style={{ display: 'flex', minWidth: 0, maxWidth: '760px' }}>
          {truncate(item.wishlist.title, 58)}
        </div>
        <div style={{ display: 'flex', color: '#f5f7ff', fontWeight: 600 }}>
          {truncate(item.wishlist.owner.displayName, 36)}
        </div>
      </div>
    </div>,
    { ...size }
  );
}
