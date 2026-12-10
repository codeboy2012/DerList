import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { importCsvBackup, restoreJsonBackup } from '@/lib/backup/restore';
import { checkRateLimit } from '@/lib/security/rate-limit';

/** 5 MB is far more than a text backup needs and keeps the parse bounded. */
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/**
 * POST /api/account/import
 *
 * Add data from a CSV file or a DerList JSON export. Importing is additive:
 * nothing in the account is replaced or removed. Collections restored from a
 * file start private.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const rate = checkRateLimit(`account-import:${user.id}`, 10, 10 * 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: 'Too many imports. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'Send the file as form data.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return Response.json({ error: 'Choose a CSV or JSON file.' }, { status: 400 });
  }

  if (file.size === 0) {
    return Response.json({ error: 'The file is empty.' }, { status: 400 });
  }

  if (file.size > MAX_IMPORT_BYTES) {
    return Response.json({ error: 'The file is larger than 5 MB.' }, { status: 413 });
  }

  let text: string;
  try {
    text = await file.text();
  } catch {
    return Response.json({ error: 'Could not read the file.' }, { status: 400 });
  }

  if (!text.trim()) {
    return Response.json({ error: 'The file is empty.' }, { status: 400 });
  }

  const name = file.name.toLowerCase();
  const looksLikeJson =
    name.endsWith('.json') || (!name.endsWith('.csv') && text.trimStart().startsWith('{'));

  try {
    if (looksLikeJson) {
      let payload: unknown;
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        return Response.json({ error: 'The JSON file is not valid JSON.' }, { status: 400 });
      }

      const summary = await restoreJsonBackup(payload, user.id);
      revalidatePath('/wishlists');
      revalidatePath('/dashboard');
      return Response.json(summary);
    }

    const summary = await importCsvBackup(text, user.id);
    revalidatePath('/wishlists');
    revalidatePath('/dashboard');
    return Response.json(summary);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Import failed.' },
      { status: 400 }
    );
  }
}
