import { expect, test, type Page } from '@playwright/test';
import {
  createTestCollection,
  createTestUser,
  deleteTestUsers,
  prisma,
  signIn,
  uniqueSuffix,
} from './helpers';

/**
 * The full product editor shows a live DerList Product View. These checks keep
 * the live preview, the phone pane switch and the merged seller card covered.
 */
test.describe('product editor live preview and Product View sellers', () => {
  let user: { id: string };
  let collection: { id: string; title: string };
  let product: { id: string };
  let firstItem: { id: string; title: string };
  let secondItem: { id: string; title: string; productId: string | null };

  const stamp = uniqueSuffix();
  const productTitle = `Sony WH-1000XM5 Wireless Noise Canceling Headphones ${stamp}`;
  const secondItemTitle = `Second tracked copy ${stamp}`;
  const editedTitle = `Sony WH-1000XM5 edited preview ${stamp}`;
  const sellers = [
    {
      id: '1',
      name: 'Best Buy',
      logo: '/icons/icon-192.png',
      price: '328.00',
      shipping: 'Free',
      url: 'https://bestbuy.test/sony-wh-1000xm5',
      availability: 'In stock',
      isPreferred: true,
    },
    {
      id: '2',
      name: 'B&H Photo Video',
      logo: '/icons/icon-192.png',
      price: '319.00',
      shipping: 'Free',
      url: 'https://bhphotovideo.test/sony-wh-1000xm5',
      availability: 'In stock',
    },
  ];

  test.beforeAll(async () => {
    user = await createTestUser('editor-preview');
    collection = await createTestCollection(user.id, `Preview collection ${stamp}`);
    product = await prisma.product.create({
      data: {
        title: productTitle,
        canonicalUrl: `https://bestbuy.test/preview-${stamp}`,
        domain: 'bestbuy.test',
        retailer: 'Best Buy',
        brand: 'Sony',
        image: '/icons/icon-192.png',
        currentPrice: 328,
        currency: 'USD',
        inStock: true,
        specifications: JSON.stringify({ 'Battery life': '30 hours' }),
      },
      select: { id: true },
    });

    firstItem = await prisma.wishlistItem.create({
      data: {
        wishlistId: collection.id,
        productId: product.id,
        title: productTitle,
        description: 'Noise canceling headphones with 30 hours of battery life.',
        url: 'https://bestbuy.test/sony-wh-1000xm5',
        image: '/icons/icon-192.png',
        brand: 'Sony',
        retailer: 'Best Buy',
        currentPrice: 328,
        originalPrice: 399,
        currency: 'USD',
        notes: 'Wait for a sale below $300.',
        position: 0,
        metadata: JSON.stringify({
          sellers,
          specs: [{ id: '1', key: 'Battery life', value: '30', unit: 'hours' }],
          priceHistory: [{ date: '2026-11-01', price: 328, seller: 'Best Buy' }],
        }),
      },
      select: { id: true, title: true },
    });

    secondItem = await prisma.wishlistItem.create({
      data: {
        wishlistId: collection.id,
        productId: product.id,
        title: secondItemTitle,
        position: 1,
        metadata: JSON.stringify({
          sellers: [
            {
              id: '1',
              name: 'Amazon',
              logo: '/icons/icon-192.png',
              price: '349.99',
              shipping: 'Free',
              url: 'https://amazon.test/sony-wh-1000xm5',
              availability: 'In stock',
            },
          ],
        }),
      },
      select: { id: true, title: true, productId: true },
    });
  });

  test.afterAll(async () => {
    await deleteTestUsers([user.id]);
    await prisma.product.deleteMany({ where: { id: product.id } });
  });

  async function openEditor(page: Page, title: string) {
    await page.goto(`/wishlists/${collection.id}`);
    await page
      .locator('article', { hasText: title })
      .getByRole('button', { name: 'Edit', exact: true })
      .click();
    await page.getByRole('button', { name: 'Full product editor' }).click();

    const drawer = page.getByRole('dialog');
    await expect(drawer.getByText('Edit Product')).toBeVisible();
    await expect(drawer.getByLabel('Product name')).toHaveValue(title);
    return drawer;
  }

  test('links the product title and Product View action to the product page', async ({
    browser,
  }) => {
    const context = await signIn(browser, user.id, { viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(`/wishlists/${collection.id}`);

    const row = page.locator('article', { hasText: firstItem.title });
    const titleLink = row.getByRole('link', { name: firstItem.title, exact: true });
    const actionLink = row.getByRole('link', {
      name: `Product View for ${firstItem.title}`,
      exact: true,
    });

    await expect(titleLink).toHaveAttribute('href', `/products/${product.id}`);
    await expect(actionLink).toHaveAttribute('href', `/products/${product.id}`);
    await expect(actionLink).toContainText('Product View');

    await titleLink.click();
    await expect(page).toHaveURL(new RegExp(`/products/${product.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: productTitle })).toBeVisible();

    await context.close();
  });

  test('follows unsaved form changes in the side preview', async ({ browser }) => {
    const context = await signIn(browser, user.id, { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const drawer = await openEditor(page, firstItem.title);
    const preview = drawer.getByRole('complementary', { name: 'Live product preview' });

    await expect(preview.getByRole('heading', { level: 3, name: firstItem.title })).toBeVisible();
    await expect(preview.getByText('B&H Photo Video')).toBeVisible();

    await drawer.getByLabel('Product name').fill(editedTitle);
    await expect(preview.getByRole('heading', { level: 3, name: editedTitle })).toBeVisible();

    await drawer.getByLabel('Current price').fill('279.50');
    await expect(preview.getByText('$279.50', { exact: true })).toBeVisible();
    await expect(preview.getByText('$399.00', { exact: true })).toBeVisible();

    await context.close();
  });

  test('switches between Edit and Preview on a phone', async ({ browser }) => {
    const context = await signIn(browser, user.id, { viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const drawer = await openEditor(page, firstItem.title);
    const preview = drawer.getByRole('complementary', { name: 'Live product preview' });
    const nameField = drawer.getByLabel('Product name');
    const editButton = drawer.getByRole('button', { name: 'Edit', exact: true });
    const previewButton = drawer.getByRole('button', { name: 'Preview', exact: true });

    await expect(nameField).toBeVisible();
    await expect(preview).toBeHidden();
    await expect(editButton).toHaveAttribute('aria-pressed', 'true');

    await previewButton.click();
    await expect(preview).toBeVisible();
    await expect(nameField).toBeHidden();
    await expect(previewButton).toHaveAttribute('aria-pressed', 'true');
    await expect(preview.getByRole('heading', { name: /All sellers/ })).toBeVisible();
    await expect(preview.getByText('B&H Photo Video', { exact: true })).toBeVisible();

    await editButton.click();
    await expect(nameField).toBeVisible();
    await expect(preview).toBeHidden();
    await expect(editButton).toHaveAttribute('aria-pressed', 'true');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await context.close();
  });

  test('shows sellers from every tracked copy on the Product View page', async ({ browser }) => {
    const context = await signIn(browser, user.id, { viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(`/products/${product.id}`);

    await expect(page.getByRole('heading', { level: 1, name: productTitle })).toBeVisible();
    const sellerCard = page
      .getByRole('heading', { name: /All sellers/ })
      .locator('..')
      .locator('..');
    await expect(sellerCard.getByText('3', { exact: true })).toBeVisible();
    await expect(sellerCard.getByText('Best Buy', { exact: true })).toBeVisible();
    await expect(sellerCard.getByText('B&H Photo Video', { exact: true })).toBeVisible();
    await expect(sellerCard.getByText('Amazon', { exact: true })).toBeVisible();
    await expect(sellerCard.getByText('Preferred', { exact: true })).toBeVisible();
    await expect(sellerCard.getByText('USD 328.00', { exact: true })).toBeVisible();
    await expect(sellerCard.getByText('USD 319.00', { exact: true })).toBeVisible();
    await expect(sellerCard.getByText('USD 349.99', { exact: true })).toBeVisible();

    await expect(sellerCard.getByRole('link', { name: 'Open Best Buy' })).toHaveAttribute(
      'href',
      'https://bestbuy.test/sony-wh-1000xm5'
    );
    await expect(sellerCard.getByRole('link', { name: 'Open B&H Photo Video' })).toHaveAttribute(
      'href',
      'https://bhphotovideo.test/sony-wh-1000xm5'
    );
    await expect(sellerCard.getByRole('link', { name: 'Open Amazon' })).toHaveAttribute(
      'href',
      'https://amazon.test/sony-wh-1000xm5'
    );

    // Amazon exists only on the second tracked copy, so the card proves both
    // copies were merged instead of reading only the product's main item.
    expect(secondItem.productId).toBe(product.id);
    await context.close();
  });
});
