'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import {
  COLLECTION_DEFAULTS_MAX_AGE,
  COLLECTION_FILTER_COOKIE,
  COLLECTION_FILTER_VALUES,
  COLLECTION_SORT_COOKIE,
  COLLECTION_SORT_VALUES,
  COLLECTION_VIEW_COOKIE,
  COLLECTION_VIEW_VALUES,
} from '@/lib/preferences/collection-defaults';
import type { ActionState } from '../../../(auth)/actions';

const collectionDefaultsSchema = z.object({
  sort: z.enum(COLLECTION_SORT_VALUES),
  filter: z.enum(COLLECTION_FILTER_VALUES),
  view: z.enum(COLLECTION_VIEW_VALUES),
});

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: COLLECTION_DEFAULTS_MAX_AGE,
};

/**
 * Persist the browser-scoped defaults used when a collection is opened without
 * an explicit sort, filter, or view query parameter.
 */
export async function saveCollectionDefaultsAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireUser();

  const parsed = collectionDefaultsSchema.safeParse({
    sort: formData.get('sort'),
    filter: formData.get('filter'),
    view: formData.get('view'),
  });

  if (!parsed.success) {
    return {
      success: false,
      error: 'Choose a valid sort order, item filter, and view.',
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(COLLECTION_SORT_COOKIE, parsed.data.sort, cookieOptions);
  cookieStore.set(COLLECTION_FILTER_COOKIE, parsed.data.filter, cookieOptions);
  cookieStore.set(COLLECTION_VIEW_COOKIE, parsed.data.view, cookieOptions);

  revalidatePath('/settings/collections');
  revalidatePath('/wishlists', 'layout');

  return { success: true };
}

/** Remove the stored defaults so DerList's built-in defaults apply again. */
export async function resetCollectionDefaultsAction(): Promise<void> {
  await requireUser();

  const cookieStore = await cookies();
  cookieStore.delete(COLLECTION_SORT_COOKIE);
  cookieStore.delete(COLLECTION_FILTER_COOKIE);
  cookieStore.delete(COLLECTION_VIEW_COOKIE);

  revalidatePath('/settings/collections');
  revalidatePath('/wishlists', 'layout');
}
