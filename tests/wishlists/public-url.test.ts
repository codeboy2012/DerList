import { describe, expect, it, vi } from 'vitest';
import { publicWishlistPath, publicWishlistUrl } from '@/lib/wishlists/public-url';

vi.mock('@/lib/site-config', () => ({
  siteConfig: { url: 'https://derlist.example/' },
}));

describe('public wishlist URLs', () => {
  it('encodes both path segments', () => {
    expect(publicWishlistPath('Jane Doe', 'my list')).toBe('/Jane%20Doe/my%20list');
  });

  it('always opens the category view', () => {
    expect(publicWishlistUrl('jane', 'pc-build')).toBe(
      'https://derlist.example/jane/pc-build?view=category'
    );
  });
});
