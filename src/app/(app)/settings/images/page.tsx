import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { isBackgroundRemovalConfigured } from '@/lib/images/processing';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { ImageSettingsForm } from './ImageSettingsForm';

export const metadata: Metadata = {
  title: `Product images — ${siteConfig.name}`,
};

export default async function ImageSettingsPage() {
  const user = await requireUser();

  const settings = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { autoRemoveBackground: true, mainImageOnly: true },
  });

  return (
    <ImageSettingsForm
      initialSettings={settings}
      removalConfigured={isBackgroundRemovalConfigured()}
    />
  );
}
