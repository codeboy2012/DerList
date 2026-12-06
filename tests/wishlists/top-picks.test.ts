import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeTopPicks } from '@/lib/wishlists/top-picks';

const session: { user: { id: string; role: 'USER' } | null } = { user: null };

const prismaMock = vi.hoisted(() => ({
  wishlist: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  wishlistItem: {
    findMany: vi.fn(),
  },
}));

vi.mock('@/lib/auth', () => ({
  getCurrentUser: async () => session.user,
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { PUT: putTopPicks } = await import('@/app/api/wishlists/[id]/top-picks/route');

describe('sanitizeTopPicks', () => {
  it('drops stale ids, normalizes positions and removes duplicates', () => {
    expect(
      sanitizeTopPicks(
        [
          { position: 3, itemId: 'c' },
          { position: 1, itemId: 'deleted' },
          { position: 2, itemId: 'b' },
          { position: 1, itemId: 'a' },
          { position: 2, itemId: 'b' },
          { position: 4, itemId: 'c' },
        ],
        ['a', 'b', 'c']
      )
    ).toEqual([
      { position: 1, itemId: 'a' },
      { position: 2, itemId: 'b' },
      { position: 3, itemId: 'c' },
    ]);
  });

  it('returns an empty list for malformed stored data', () => {
    expect(sanitizeTopPicks(null, ['a'])).toEqual([]);
    expect(sanitizeTopPicks([{ position: '1', itemId: 'a' }, null], ['a'])).toEqual([]);
  });
});

describe('Top Picks API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session.user = { id: 'user-1', role: 'USER' };
    prismaMock.wishlist.findFirst.mockResolvedValue({ id: 'wishlist-1' });
    prismaMock.wishlist.update.mockImplementation(async ({ data }) => ({
      id: 'wishlist-1',
      topPicks: data.topPicks,
    }));
  });

  function request(topPicks: Array<{ position: number; itemId: string }>) {
    return putTopPicks(
      new Request('http://localhost/api/wishlists/wishlist-1/top-picks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topPicks }),
      }),
      { params: Promise.resolve({ id: 'wishlist-1' }) }
    );
  }

  it('saves valid picks and silently drops a removed product', async () => {
    prismaMock.wishlistItem.findMany.mockResolvedValue([{ id: 'active-item' }]);

    const response = await request([
      { position: 1, itemId: 'deleted-item-id' },
      { position: 2, itemId: 'active-item' },
    ]);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      topPicks: [{ position: 1, itemId: 'active-item' }],
    });
    expect(prismaMock.wishlist.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'wishlist-1' },
        data: { topPicks: [{ position: 1, itemId: 'active-item' }] },
      })
    );
    expect(prismaMock.wishlistItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          wishlistId: 'wishlist-1',
          archived: false,
          purchased: false,
        }),
      })
    );
  });

  it('clears all picks when every saved id is stale', async () => {
    prismaMock.wishlistItem.findMany.mockResolvedValue([]);

    const response = await request([{ position: 1, itemId: 'deleted-item-id' }]);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ success: true, topPicks: [] });
    expect(prismaMock.wishlist.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { topPicks: [] } })
    );
  });

  it('rejects an invalid payload before touching the database', async () => {
    const response = await request([{ position: 9, itemId: 'active-item' }]);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: 'Position must be 1, 2, or 3' });
    expect(prismaMock.wishlistItem.findMany).not.toHaveBeenCalled();
  });
});
