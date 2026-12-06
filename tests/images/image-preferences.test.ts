import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyImagePreferences,
  getBackgroundRemovalModel,
  getImagePreferences,
  isBackgroundRemovalConfigured,
  removeImageBackground,
} from '@/lib/images/processing';

const state = vi.hoisted(() => ({
  settings: { autoRemoveBackground: false, mainImageOnly: false },
  missingUser: false,
  mediaCreate: vi.fn(async () => ({})),
  storageSave: vi.fn(async () => 'products/processed.png'),
  storageUrl: vi.fn(() => '/uploads/products/processed.png'),
  fetch: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: async () => (state.missingUser ? null : state.settings),
    },
    media: {
      create: state.mediaCreate,
    },
  },
}));

vi.mock('@/lib/uploads', () => ({
  getStorage: () => ({
    save: state.storageSave,
    getUrl: state.storageUrl,
  }),
}));

describe('product image preferences', () => {
  beforeEach(() => {
    state.settings = { autoRemoveBackground: false, mainImageOnly: false };
    state.missingUser = false;
    delete process.env.IMAGE_REMOVAL_URL;
    delete process.env.IMAGE_REMOVAL_MODEL;
    state.mediaCreate.mockClear();
    state.storageSave.mockClear();
    state.storageUrl.mockClear();
    state.fetch.mockReset();
    vi.stubGlobal('fetch', state.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.IMAGE_REMOVAL_URL;
    delete process.env.IMAGE_REMOVAL_MODEL;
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

  it('treats background removal as on when a user row cannot be loaded', async () => {
    state.missingUser = true;

    await expect(getImagePreferences('user-1')).resolves.toEqual({
      autoRemoveBackground: true,
      mainImageOnly: false,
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

  it('defaults to the permissively licensed u2net model', () => {
    expect(getBackgroundRemovalModel()).toBe('u2net');
  });

  it('uses a configured rembg model', () => {
    process.env.IMAGE_REMOVAL_MODEL = 'isnet-general-use';

    expect(getBackgroundRemovalModel()).toBe('isnet-general-use');
  });

  it('sends the model to rembg and stores the transparent result', async () => {
    const uploadDir = await mkdtemp(join(tmpdir(), 'derlist-rembg-'));
    const previousUploadDir = process.env.UPLOAD_DIR;
    process.env.UPLOAD_DIR = uploadDir;
    process.env.IMAGE_REMOVAL_URL = 'http://rembg.test:7000';
    state.fetch.mockResolvedValue(new Response(new Uint8Array([137, 80, 78, 71]), { status: 200 }));

    try {
      await writeFile(join(uploadDir, 'source.png'), new Uint8Array([1, 2, 3]));

      const result = await removeImageBackground('/uploads/source.png', 'user-1');

      expect(result).toBe('/uploads/products/processed.png');
      expect(state.fetch).toHaveBeenCalledTimes(1);

      const requestUrl = new URL(String(state.fetch.mock.calls[0]?.[0]));
      const requestInit = state.fetch.mock.calls[0]?.[1] as RequestInit;
      expect(requestUrl.pathname).toBe('/api/remove');
      expect(requestUrl.searchParams.get('model')).toBe('u2net');
      expect(requestInit.method).toBe('POST');

      expect(state.storageSave).toHaveBeenCalledWith(
        expect.any(Buffer),
        expect.stringMatching(/\.png$/),
        'products'
      );
      expect(state.mediaCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          mimeType: 'image/png',
          uploadedById: 'user-1',
          purpose: 'product_image',
        }),
      });
    } finally {
      if (previousUploadDir === undefined) {
        delete process.env.UPLOAD_DIR;
      } else {
        process.env.UPLOAD_DIR = previousUploadDir;
      }
      await rm(uploadDir, { recursive: true, force: true });
    }
  });
});
