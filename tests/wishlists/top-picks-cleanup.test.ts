import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearStoredTopPicks,
  removeItemsFromStoredTopPicks,
  removeTopPicksForItems,
} from '@/lib/wishlists/top-picks';

const prismaMock = vi.hoisted(() => ({
  wishlist: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  wishlistItem: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
    update: vi.fn(),
  },
  $transaction: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const { runBulkAction } = await import('@/lib/services/wishlist-bulk');

function storedPicksClient(topPicks: unknown) {
  const findUnique = vi.fn().mockResolvedValue({ topPicks });
  const update = vi.fn().mockResolvedValue({});
  return {
    client: { wishlist: { findUnique, update } },
    findUnique,
    update,
  };
}

describe('top-picks cleanup helpers', () => {
  it('removes deleted, archived, or moved ids and compacts remaining ranks', () => {
    expect(
      removeTopPicksForItems(
        [
          { position: 1, itemId: 'deleted' },
          { position: 2, itemId: 'kept' },
          { position: 3, itemId: 'moved' },
        ],
        ['deleted', 'moved']
      )
    ).toEqual([{ position: 1, itemId: 'kept' }]);
  });

  it('updates the stored JSON only when a pick references a removed item', async () => {
    const { client, update } = storedPicksClient([
      { position: 1, itemId: 'deleted' },
      { position: 2, itemId: 'kept' },
    ]);

    await expect(
      removeItemsFromStoredTopPicks(client as never, 'wishlist-1', ['deleted'])
    ).resolves.toBe(true);
    expect(update).toHaveBeenCalledWith({
      where: { id: 'wishlist-1' },
      data: { topPicks: [{ position: 1, itemId: 'kept' }] },
    });
  });

  it('does not write when no stored pick matches the removed items', async () => {
    const { client, update } = storedPicksClient([{ position: 1, itemId: 'kept' }]);

    await expect(
      removeItemsFromStoredTopPicks(client as never, 'wishlist-1', ['not-picked'])
    ).resolves.toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('clears all stored picks when a collection is emptied', async () => {
    const { client, update } = storedPicksClient([{ position: 1, itemId: 'deleted' }]);

    await expect(clearStoredTopPicks(client as never, 'wishlist-1')).resolves.toBe(true);
    expect(update).toHaveBeenCalledWith({
      where: { id: 'wishlist-1' },
      data: { topPicks: [] },
    });
  });
});

describe('bulk item actions clean stored Top Picks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(
      async (
        argument: ((transaction: typeof prismaMock) => Promise<unknown>) | Promise<unknown>[]
      ) => {
        if (typeof argument === 'function') return argument(prismaMock);
        return Promise.all(argument);
      }
    );
    prismaMock.wishlist.findFirst.mockResolvedValue({
      id: 'wishlist-1',
      title: 'Wishlist',
    });
    prismaMock.wishlist.findUnique.mockResolvedValue({
      topPicks: [
        { position: 1, itemId: 'item-1' },
        { position: 2, itemId: 'item-2' },
      ],
    });
    prismaMock.wishlist.update.mockResolvedValue({});
  });

  it('removes archived items from the stored picks', async () => {
    prismaMock.wishlistItem.updateMany.mockResolvedValue({ count: 1 });

    const result = await runBulkAction({
      userId: 'user-1',
      wishlistId: 'wishlist-1',
      itemIds: ['item-1'],
      operation: 'archive',
    });

    expect(result.updated).toBe(1);
    expect(prismaMock.wishlist.update).toHaveBeenCalledWith({
      where: { id: 'wishlist-1' },
      data: { topPicks: [{ position: 1, itemId: 'item-2' }] },
    });
  });

  it('removes deleted items from the stored picks', async () => {
    prismaMock.wishlistItem.deleteMany.mockResolvedValue({ count: 1 });

    const result = await runBulkAction({
      userId: 'user-1',
      wishlistId: 'wishlist-1',
      itemIds: ['item-1'],
      operation: 'delete',
      mode: 'active',
    });

    expect(result.updated).toBe(1);
    expect(prismaMock.wishlist.update).toHaveBeenCalledWith({
      where: { id: 'wishlist-1' },
      data: { topPicks: [{ position: 1, itemId: 'item-2' }] },
    });
  });

  it('removes moved items from the source collection picks', async () => {
    prismaMock.wishlist.findFirst
      .mockResolvedValueOnce({ id: 'wishlist-1', title: 'Source' })
      .mockResolvedValueOnce({ id: 'wishlist-2', title: 'Target' });
    prismaMock.wishlistItem.findMany.mockResolvedValue([{ id: 'item-1', category: null }]);
    prismaMock.wishlistItem.findFirst.mockResolvedValue({ position: 0 });
    prismaMock.wishlistItem.update.mockResolvedValue({});

    const result = await runBulkAction({
      userId: 'user-1',
      wishlistId: 'wishlist-1',
      itemIds: ['item-1'],
      operation: 'move',
      targetCollectionId: 'wishlist-2',
    });

    expect(result.updated).toBe(1);
    expect(prismaMock.wishlist.update).toHaveBeenCalledWith({
      where: { id: 'wishlist-1' },
      data: { topPicks: [{ position: 1, itemId: 'item-2' }] },
    });
  });
});
