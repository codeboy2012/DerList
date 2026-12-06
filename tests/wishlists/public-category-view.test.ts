import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const { wishlist } = vi.hoisted(() => ({
  wishlist: {
    id: 'wishlist-1',
    ownerId: 'user-1',
    slug: 'pc-build',
    title: 'PC build',
    description: null,
    notice: null,
    icon: null,
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    owner: { username: 'jane', displayName: 'Jane' },
    items: [
      {
        id: 'item-1',
        title: 'Keyboard',
        brand: null,
        retailer: 'Example Store',
        category: 'Desk',
        currentPrice: '99.00',
        currency: 'USD',
        image: null,
        url: 'https://example.test/keyboard',
        quantity: 1,
      },
      {
        id: 'item-2',
        title: 'Headphones',
        brand: null,
        retailer: null,
        category: 'Audio',
        currentPrice: null,
        currency: 'USD',
        image: null,
        url: null,
        quantity: 1,
      },
    ],
  },
}));

vi.mock('@/lib/auth', () => ({ getCurrentUser: async () => null }));
vi.mock('@/lib/site-config', () => ({
  siteConfig: { name: 'DerList', url: 'https://derlist.example' },
}));
vi.mock('@/lib/wishlists/public', () => ({
  getPublicWishlist: async () => wishlist,
  getPublicViewerAccess: async () => 'anonymous',
}));
vi.mock('@/app/[username]/[wishlist]/actions', () => ({
  requestWishlistAccessAction: async () => {},
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ href, children }: { href?: string; children?: ReactNode }) =>
      createElement('a', { href }, children),
  };
});

describe('public category view', () => {
  it('groups items into category sections', async () => {
    const { default: PublicWishlistPage } = await import('@/app/[username]/[wishlist]/page');

    const html = renderToStaticMarkup(
      await PublicWishlistPage({
        params: Promise.resolve({ username: 'jane', wishlist: 'pc-build' }),
        searchParams: Promise.resolve({ view: 'category' }),
      })
    );

    expect(html).toContain('>Audio</h2>');
    expect(html).toContain('>Desk</h2>');
    expect(html).toContain('Headphones');
    expect(html).toContain('Keyboard');
    expect(html).toContain('1 item');
  });

  it('defaults to category sections when no view is requested', async () => {
    const { default: PublicWishlistPage } = await import('@/app/[username]/[wishlist]/page');

    const html = renderToStaticMarkup(
      await PublicWishlistPage({
        params: Promise.resolve({ username: 'jane', wishlist: 'pc-build' }),
        searchParams: Promise.resolve({}),
      })
    );

    expect(html).toContain('>Audio</h2>');
    expect(html).toContain('>Desk</h2>');
    expect(html).toContain('Keyboard');
    expect(html).toContain('Headphones');
  });

  it('keeps the flat list when explicitly requested', async () => {
    const { default: PublicWishlistPage } = await import('@/app/[username]/[wishlist]/page');

    const html = renderToStaticMarkup(
      await PublicWishlistPage({
        params: Promise.resolve({ username: 'jane', wishlist: 'pc-build' }),
        searchParams: Promise.resolve({ view: 'list' }),
      })
    );

    expect(html).not.toContain('>Desk</h2>');
    expect(html).toContain('Keyboard');
    expect(html).toContain('Headphones');
  });
});
