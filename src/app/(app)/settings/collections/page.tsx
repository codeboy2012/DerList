import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { requireUser } from '@/lib/auth';
import { readCollectionDefaults } from '@/lib/preferences/collection-defaults';
import { siteConfig } from '@/lib/site-config';
import { CollectionDefaultsForm } from './CollectionDefaultsForm';

export const metadata: Metadata = {
  title: `Collections — ${siteConfig.name}`,
};

export default async function CollectionSettingsPage() {
  await requireUser();

  const cookieStore = await cookies();
  const defaults = readCollectionDefaults((name) => cookieStore.get(name)?.value);

  return <CollectionDefaultsForm initialDefaults={defaults} />;
}
