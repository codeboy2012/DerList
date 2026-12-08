import { describe, expect, it } from 'vitest';
import * as notFoundRoute from '@/app/api/[[...path]]/route';

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] as const;

describe('unknown API routes', () => {
  it.each(METHODS)('%s answers with a JSON 404', async (method) => {
    const handler = notFoundRoute[method];

    const response = await handler();

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('no-store');

    if (method !== 'HEAD') {
      await expect(response.json()).resolves.toEqual({
        success: false,
        error: 'Not found.',
        code: 'not_found',
      });
    }
  });

  it('handles an unmatched path with no remaining segments', async () => {
    const response = await notFoundRoute.GET();

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({ code: 'not_found' });
  });
});
