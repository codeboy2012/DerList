/**
 * Product write integrity.
 *
 * Product rows are shared between accounts, but writes to them are not. These
 * tests pin the boundaries:
 *  - confirming an import never rewrites a product that only another account
 *    tracks, and identifier matches cannot adopt another account's record;
 *  - adding a manual product with an already-known URL reuses the shared row
 *    instead of crashing on the unique canonical-URL constraint, and performs
 *    no writes when the item is rejected as a duplicate;
 *  - clear_wishlist clears one collection and never every collection.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const session: { user: { id: string; role: 'USER' } | null } = { user: null };

vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    if (!session.user) throw new Error('requireUser called without a test session');
    return session.user;
  },
  getCurrentUser: async () => session.user,
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const hasDatabase = Boolean(process.env.DATABASE_URL);

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe.skipIf(!hasDatabase)('product write integrity', () => {
  let prisma: typeof import('@/lib/prisma').prisma;
  let productActions: typeof import('@/app/(app)/wishlists/[id]/product-actions');
  let assistantTools: typeof import('@/lib/services/assistant-tools');

  let userA: { id: string };
  let userB: { id: string };
  let collectionA: { id: string };
  let collectionB: { id: string };

  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const extraProductIds: string[] = [];

  const url = (name: string) => `https://example.test/${name}-${suffix}`;

  beforeAll(async () => {
    ({ prisma } = await import('@/lib/prisma'));
    productActions = await import('@/app/(app)/wishlists/[id]/product-actions');
    assistantTools = await import('@/lib/services/assistant-tools');

    userA = await prisma.user.create({
      data: {
        email: `write-a-${suffix}@example.test`,
        username: `write-a-${suffix}`,
        displayName: 'Write A',
        passwordHash: 'not-a-real-hash',
        role: 'USER',
      },
      select: { id: true },
    });
    userB = await prisma.user.create({
      data: {
        email: `write-b-${suffix}@example.test`,
        username: `write-b-${suffix}`,
        displayName: 'Write B',
        passwordHash: 'not-a-real-hash',
        role: 'USER',
      },
      select: { id: true },
    });
  });

  beforeEach(async () => {
    const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    collectionA = await prisma.wishlist.create({
      data: { ownerId: userA.id, title: 'Write A', slug: `write-a-${stamp}` },
      select: { id: true },
    });
    collectionB = await prisma.wishlist.create({
      data: { ownerId: userB.id, title: 'Write B', slug: `write-b-${stamp}` },
      select: { id: true },
    });
    session.user = { id: userA.id, role: 'USER' };
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } });
    await prisma.product.deleteMany({
      where: {
        OR: [{ canonicalUrl: { contains: suffix } }, { id: { in: extraProductIds } }],
      },
    });
    await prisma.$disconnect();
  });

  function importForm(wishlistId: string, overrides: Record<string, string> = {}) {
    return formData({
      wishlistId,
      canonicalUrl: url('import'),
      normalizedUrl: url('import').toLowerCase(),
      domain: 'example.test',
      retailer: 'Example Store',
      title: 'Imported product',
      description: 'From the shop',
      brand: 'Example Brand',
      sku: '',
      mpn: '',
      gtin: '',
      image: '',
      gallery: '[]',
      currentPrice: '19.99',
      currency: 'USD',
      inStock: 'true',
      availability: 'In stock',
      ...overrides,
    });
  }

  function manualForm(wishlistId: string, overrides: Record<string, string> = {}) {
    return formData({
      wishlistId,
      title: 'Manual product',
      description: '',
      url: '',
      image: '',
      brand: '',
      retailer: '',
      currentPrice: '25',
      currency: 'USD',
      sku: '',
      ...overrides,
    });
  }

  // ── Import confirm: cross-tenant product writes ──

  it("does not adopt or overwrite another account's product through identifiers", async () => {
    const gtin = `gtin-${suffix}`;
    const foreign = await prisma.product.create({
      data: {
        title: 'Private entry',
        brand: 'Example Brand',
        gtin,
        currentPrice: 349.99,
        currency: 'USD',
        source: 'MANUAL',
      },
      select: { id: true },
    });
    extraProductIds.push(foreign.id);
    await prisma.wishlistItem.create({
      data: {
        wishlistId: collectionB.id,
        productId: foreign.id,
        title: 'Private entry',
        position: 0,
      },
    });

    const result = await productActions.confirmImportAction(
      { success: false },
      importForm(collectionA.id, {
        canonicalUrl: url('gtin-import'),
        normalizedUrl: url('gtin-import'),
        title: 'Private entry',
        brand: 'Example Brand',
        gtin,
        currentPrice: '1.00',
        currency: 'EUR',
      })
    );

    expect(result.success).toBe(true);

    const storedForeign = await prisma.product.findUniqueOrThrow({ where: { id: foreign.id } });
    expect(storedForeign.currentPrice?.toString()).toBe('349.99');
    expect(storedForeign.currency).toBe('USD');
    expect(storedForeign.inStock).toBeNull();
    expect(await prisma.priceHistory.count({ where: { productId: foreign.id } })).toBe(0);
    expect(await prisma.productChange.count({ where: { productId: foreign.id } })).toBe(0);

    const item = await prisma.wishlistItem.findFirstOrThrow({
      where: { wishlistId: collectionA.id },
    });
    expect(item.productId).not.toBe(foreign.id);
    expect(item.currentPrice?.toString()).toBe('1');
  });

  it("links another account's imported product read-only on first import", async () => {
    const sharedUrl = url('shared-import');

    session.user = { id: userB.id, role: 'USER' };
    const first = await productActions.confirmImportAction(
      { success: false },
      importForm(collectionB.id, {
        canonicalUrl: sharedUrl,
        normalizedUrl: sharedUrl,
        currentPrice: '42.99',
      })
    );
    expect(first.success).toBe(true);

    const product = await prisma.product.findUniqueOrThrow({ where: { canonicalUrl: sharedUrl } });
    const historyBefore = await prisma.priceHistory.count({ where: { productId: product.id } });
    const fetchedAtBefore = product.lastFetchedAt;

    session.user = { id: userA.id, role: 'USER' };
    const second = await productActions.confirmImportAction(
      { success: false },
      importForm(collectionA.id, {
        canonicalUrl: sharedUrl,
        normalizedUrl: sharedUrl,
        currentPrice: '1.99',
        currency: 'EUR',
        inStock: 'true',
        availability: 'Price error',
      })
    );

    expect(second.success).toBe(true);

    const stored = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(stored.currentPrice?.toString()).toBe('42.99');
    expect(stored.currency).toBe('USD');
    expect(stored.availability).toBe('In stock');
    expect(stored.lastFetchedAt?.toISOString()).toBe(fetchedAtBefore?.toISOString());

    // The observation itself is kept, attributed to the import confirm rather
    // than to a verified fetch.
    const observations = await prisma.priceHistory.findMany({
      where: { productId: product.id },
      orderBy: { recordedAt: 'desc' },
    });
    expect(observations).toHaveLength(historyBefore + 1);
    expect(observations[0].price.toString()).toBe('1.99');
    expect(observations[0].currency).toBe('EUR');
    expect(observations[0].extractionMethod).toBe('import-confirm');
    expect(observations[1].extractionMethod).toBeNull();

    // No change record: the canonical row did not change, only an observation
    // was appended.
    expect(await prisma.productChange.count({ where: { productId: product.id } })).toBe(0);

    const itemA = await prisma.wishlistItem.findFirstOrThrow({
      where: { wishlistId: collectionA.id },
    });
    expect(itemA.productId).toBe(product.id);
    expect(itemA.currentPrice?.toString()).toBe('1.99');
  });

  it('still refreshes a product the account already tracks', async () => {
    const trackedUrl = url('tracked-import');
    const product = await prisma.product.create({
      data: {
        title: 'Tracked product',
        canonicalUrl: trackedUrl,
        normalizedUrl: trackedUrl,
        currentPrice: 100,
        currency: 'USD',
        source: 'IMPORTED',
        lastFetchedAt: new Date(),
      },
      select: { id: true },
    });
    const otherCollection = await prisma.wishlist.create({
      data: { ownerId: userA.id, title: 'Tracked elsewhere', slug: `tracked-${suffix}` },
      select: { id: true },
    });
    await prisma.wishlistItem.create({
      data: {
        wishlistId: otherCollection.id,
        productId: product.id,
        title: 'Tracked product',
        url: trackedUrl,
        position: 0,
      },
    });

    const result = await productActions.confirmImportAction(
      { success: false },
      importForm(collectionA.id, {
        canonicalUrl: trackedUrl,
        normalizedUrl: trackedUrl,
        title: 'Tracked product',
        currentPrice: '90.00',
      })
    );

    expect(result.success).toBe(true);
    const stored = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(stored.currentPrice?.toString()).toBe('90');
    expect(await prisma.priceHistory.count({ where: { productId: product.id } })).toBe(1);
    expect(await prisma.productChange.count({ where: { productId: product.id } })).toBe(1);
  });

  // ── Manual add: duplicate URLs ──

  it('reuses the shared product row when the same URL is added to another collection', async () => {
    const manualUrl = url('manual-reuse');
    const otherCollection = await prisma.wishlist.create({
      data: { ownerId: userA.id, title: 'Manual elsewhere', slug: `manual-${suffix}` },
      select: { id: true },
    });

    const first = await productActions.createManualProductAction(
      { success: false },
      manualForm(collectionA.id, { url: manualUrl, title: 'First entry', currentPrice: '25' })
    );
    expect(first.success).toBe(true);

    const product = await prisma.product.findUniqueOrThrow({ where: { canonicalUrl: manualUrl } });
    const historyBefore = await prisma.priceHistory.count({ where: { productId: product.id } });

    // Before the fix this threw Prisma P2002 on the unique canonical URL.
    const second = await productActions.createManualProductAction(
      { success: false },
      manualForm(otherCollection.id, {
        url: manualUrl,
        title: 'Second entry',
        currentPrice: '30',
      })
    );
    expect(second.success).toBe(true);
    const items = await prisma.wishlistItem.findMany({
      where: { title: { in: ['First entry', 'Second entry'] } },
    });
    expect(items).toHaveLength(2);
    expect(items.every((item) => item.productId === product.id)).toBe(true);

    // The shared row is not rewritten by the second manual entry.
    const stored = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(stored.currentPrice?.toString()).toBe('25');
    expect(stored.title).toBe('First entry');
    expect(await prisma.priceHistory.count({ where: { productId: product.id } })).toBe(
      historyBefore
    );
    expect(await prisma.product.count({ where: { canonicalUrl: manualUrl } })).toBe(1);
  });

  it('reports a duplicate URL before writing anything', async () => {
    const manualUrl = url('manual-duplicate');

    await productActions.createManualProductAction(
      { success: false },
      manualForm(collectionA.id, { url: manualUrl, title: 'Original entry', currentPrice: '25' })
    );

    const product = await prisma.product.findUniqueOrThrow({ where: { canonicalUrl: manualUrl } });
    const historyBefore = await prisma.priceHistory.count({ where: { productId: product.id } });
    const itemCountBefore = await prisma.wishlistItem.count({
      where: { wishlistId: collectionA.id },
    });

    const duplicate = await productActions.createManualProductAction(
      { success: false },
      manualForm(collectionA.id, { url: manualUrl, title: 'Duplicate entry', currentPrice: '30' })
    );

    expect(duplicate.success).toBe(false);
    expect(duplicate.error).toContain('already in this wishlist');
    expect(duplicate.error).toContain('Original entry');
    expect(duplicate.fieldErrors).toBeUndefined();

    expect(await prisma.product.count({ where: { canonicalUrl: manualUrl } })).toBe(1);
    expect(await prisma.priceHistory.count({ where: { productId: product.id } })).toBe(
      historyBefore
    );
    expect(await prisma.wishlistItem.count({ where: { wishlistId: collectionA.id } })).toBe(
      itemCountBefore
    );
  });

  it("does not rewrite another account's manual product for the same URL", async () => {
    const manualUrl = url('manual-foreign');
    const foreign = await prisma.product.create({
      data: {
        title: 'B entry',
        canonicalUrl: manualUrl,
        normalizedUrl: manualUrl,
        currentPrice: 500,
        currency: 'USD',
        source: 'MANUAL',
      },
      select: { id: true },
    });
    await prisma.wishlistItem.create({
      data: { wishlistId: collectionB.id, productId: foreign.id, title: 'B entry', position: 0 },
    });

    await productActions.createManualProductAction(
      { success: false },
      manualForm(collectionA.id, { url: manualUrl, title: 'A entry', currentPrice: '10' })
    );

    const stored = await prisma.product.findUniqueOrThrow({ where: { id: foreign.id } });
    expect(stored.title).toBe('B entry');
    expect(stored.currentPrice?.toString()).toBe('500');

    const itemA = await prisma.wishlistItem.findFirstOrThrow({
      where: { wishlistId: collectionA.id },
    });
    expect(itemA.title).toBe('A entry');
    expect(itemA.productId).toBe(foreign.id);
  });

  // ── Assistant clear: collection scope ──

  async function seedItems(wishlistId: string, count: number, archived = false) {
    for (let index = 0; index < count; index++) {
      await prisma.wishlistItem.create({
        data: {
          wishlistId,
          title: `Seed ${index}`,
          position: index,
          archived,
          archivedAt: archived ? new Date() : null,
        },
      });
    }
  }

  it('clears only the requested collection and keeps archived items', async () => {
    await seedItems(collectionA.id, 2);
    await seedItems(collectionA.id, 1, true);
    await seedItems(collectionB.id, 1);

    const result = await assistantTools.executeTool(
      userA.id,
      { tool: 'clear_wishlist', args: { wishlistId: collectionA.id } },
      { 'wishlist.clear': true }
    );

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      removed: 2,
      archivedPreserved: true,
      wishlistId: collectionA.id,
    });

    expect(
      await prisma.wishlistItem.count({ where: { wishlistId: collectionA.id, archived: false } })
    ).toBe(0);
    expect(
      await prisma.wishlistItem.count({ where: { wishlistId: collectionA.id, archived: true } })
    ).toBe(1);
    expect(await prisma.wishlistItem.count({ where: { wishlistId: collectionB.id } })).toBe(1);
  });

  it('refuses to guess when several collections exist and no id is given', async () => {
    await seedItems(collectionA.id, 1);
    await seedItems(collectionB.id, 1);

    const result = await assistantTools.executeTool(
      userA.id,
      { tool: 'clear_wishlist', args: {} },
      { 'wishlist.clear': true }
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain('Which collection');
    expect(await prisma.wishlistItem.count({ where: { wishlistId: collectionA.id } })).toBe(1);
    expect(await prisma.wishlistItem.count({ where: { wishlistId: collectionB.id } })).toBe(1);
  });

  it("rejects another account's collection", async () => {
    await seedItems(collectionB.id, 1);

    const result = await assistantTools.executeTool(
      userA.id,
      { tool: 'clear_wishlist', args: { wishlistId: collectionB.id } },
      { 'wishlist.clear': true }
    );

    expect(result.success).toBe(false);
    expect(result.error).toBe('Collection not found.');
    expect(await prisma.wishlistItem.count({ where: { wishlistId: collectionB.id } })).toBe(1);
  });

  it('clears the only collection when no id is given', async () => {
    const userC = await prisma.user.create({
      data: {
        email: `write-c-${suffix}@example.test`,
        username: `write-c-${suffix}`,
        displayName: 'Write C',
        passwordHash: 'not-a-real-hash',
        role: 'USER',
      },
      select: { id: true },
    });
    const collectionC = await prisma.wishlist.create({
      data: { ownerId: userC.id, title: 'Only collection', slug: `write-c-${suffix}` },
      select: { id: true },
    });
    await seedItems(collectionC.id, 1);

    const result = await assistantTools.executeTool(
      userC.id,
      { tool: 'clear_wishlist', args: {} },
      { 'wishlist.clear': true }
    );

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ removed: 1, wishlistId: collectionC.id });
    expect(await prisma.wishlistItem.count({ where: { wishlistId: collectionC.id } })).toBe(0);

    await prisma.user.delete({ where: { id: userC.id } });
  });
});
