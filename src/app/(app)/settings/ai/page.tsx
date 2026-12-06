import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { AISettingsForm } from './AISettingsForm';

export default async function AISettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/auth/login');

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      aiProviderConfig: true,
      assistantMemory: true,
      assistantMemoryEnabled: true,
      assistantPromptMode: true,
      assistantCustomPrompt: true,
    },
  });

  const config = (dbUser?.aiProviderConfig as Record<string, unknown>) ?? {};
  const permissions = (config.assistantPermissions as Record<string, boolean>) ?? {};
  const memory = Array.isArray(dbUser?.assistantMemory)
    ? (dbUser.assistantMemory as unknown[]).filter(
        (fact): fact is string => typeof fact === 'string'
      )
    : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">AI Settings</h1>
        <p className="text-muted-foreground mt-1">
          Shape the assistant prompt, control its memory, and decide what it can do with your
          wishlists. These settings are per account.
        </p>
      </div>
      <AISettingsForm
        permissions={permissions}
        memory={memory}
        memoryEnabled={dbUser?.assistantMemoryEnabled ?? false}
        promptMode={dbUser?.assistantPromptMode ?? 'derlist'}
        customPrompt={dbUser?.assistantCustomPrompt ?? ''}
      />
    </div>
  );
}
