'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  buildSearchQuery,
  hasActiveFilters,
  parseSearchFilters,
  serializeSearchFilters,
} from '@/lib/search';

const MAX_SAVED_SEARCHES = 20;

function withParam(href: string, key: string, value: string): string {
  return `${href}${href.includes('?') ? '&' : '?'}${key}=${value}`;
}

export async function saveSearchAction(formData: FormData): Promise<void> {
  const user = await requireUser();

  const name = String(formData.get('name') ?? '')
    .trim()
    .slice(0, 60);

  const filters = parseSearchFilters({
    q: String(formData.get('q') ?? ''),
    collection: String(formData.get('collection') ?? ''),
    decision: String(formData.get('decision') ?? ''),
    priority: String(formData.get('priority') ?? ''),
    purchased: String(formData.get('purchased') ?? ''),
    sort: String(formData.get('sort') ?? ''),
  });

  if (!name) {
    redirect(withParam(buildSearchQuery(filters), 'error', 'name'));
  }

  if (!hasActiveFilters(filters)) {
    redirect('/search?error=empty');
  }

  const count = await prisma.savedSearch.count({ where: { userId: user.id } });
  if (count >= MAX_SAVED_SEARCHES) {
    redirect(withParam(buildSearchQuery(filters), 'error', 'limit'));
  }

  await prisma.savedSearch.create({
    data: {
      userId: user.id,
      name,
      query: filters.q,
      filters: serializeSearchFilters(filters),
    },
  });

  revalidatePath('/search');
  redirect(withParam(buildSearchQuery(filters), 'saved', '1'));
}

export async function deleteSavedSearchAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(formData.get('id') ?? '');

  if (!id) return;

  // Owner-scoped delete: an id from another account matches nothing.
  await prisma.savedSearch.deleteMany({ where: { id, userId: user.id } });
  revalidatePath('/search');
}
