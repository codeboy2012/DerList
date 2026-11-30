import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyImagePreferences, isBackgroundRemovalConfigured } from '@/lib/images/processing';

const state = vi.hoisted(() => ({
  settings: { autoRemoveBackground: false, mainImageOnly: false },
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => state.settings,
    },
  },
}));

describe('product image preferences', () => {
  beforeEach(() => {
    state.settings = { autoRemoveBackground: false, mainImageOnly: false };
    delete process.env.IMAGE_REMOVAL_URL;
  });

  it('keeps the primary and extra images by default', async () => {
    const result = await applyImagePreferences({
      userId: 'user-1',
      image: 'https://example.test/main.jpg',
      extraImages: ['https://example.test/extra.jpg'],
    });

    expect(result).toEqual({
      image: 'https://example.test/main.jpg',
      extraImages: ['https://example.test/extra.jpg'],
    });
  });

  it('drops every extra image when mainImageOnly is on', async () => {
    state.settings.mainImageOnly = true;

    const result = await applyImagePreferences({
      userId: 'user-1',
      image: 'https://example.test/main.jpg',
      extraImages: ['https://example.test/extra-1.jpg', 'https://example.test/extra-2.jpg'],
    });

    expect(result).toEqual({
      image: 'https://example.test/main.jpg',
      extraImages: [],
    });
  });

  it('keeps the original image when no background-removal service is configured', async () => {
    state.settings.autoRemoveBackground = true;

    const result = await applyImagePreferences({
      userId: 'user-1',
      image: 'https://example.test/main.jpg',
      extraImages: [],
    });

    expect(isBackgroundRemovalConfigured()).toBe(false);
    expect(result.image).toBe('https://example.test/main.jpg');
  });

  it('removes empty extra image entries', async () => {
    const result = await applyImagePreferences({
      userId: 'user-1',
      image: null,
      extraImages: ['', '  ', 'https://example.test/extra.jpg'],
    });

    expect(result.image).toBeNull();
    expect(result.extraImages).toEqual(['https://example.test/extra.jpg']);
  });
});
