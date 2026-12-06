import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { listAssistantModels } from '@/lib/providers/model-catalog';
import { ShoppingAssistantInterface } from './ShoppingAssistantInterface';

export default async function AssistantPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/auth/login');

  const [conversations, dbUser, models] = await Promise.all([
    prisma.shoppingConversation.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      select: {
        id: true,
        title: true,
        providerConfigId: true,
        model: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, role: true, content: true, data: true, createdAt: true },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        aiProviderConfig: true,
        assistantMemoryEnabled: true,
        assistantPromptMode: true,
        assistantMemory: true,
      },
    }),
    listAssistantModels(user.id).catch(() => []),
  ]);

  const config = (dbUser?.aiProviderConfig as Record<string, unknown>) ?? {};
  const aiPermissions = (config.assistantPermissions as Record<string, boolean>) ?? {};
  const memory = Array.isArray(dbUser?.assistantMemory)
    ? (dbUser.assistantMemory as unknown[]).filter(
        (fact): fact is string => typeof fact === 'string'
      )
    : [];

  const serializedConversations = conversations.map((c) => ({
    id: c.id,
    title: c.title,
    providerConfigId: c.providerConfigId,
    model: c.model,
    updatedAt: c.updatedAt.toISOString(),
    messages: c.messages.map((m) => ({
      id: m.id,
      role: m.role as 'user' | 'assistant',
      content: m.content,
      data: m.data as Record<string, unknown> | null,
      timestamp: m.createdAt.toISOString(),
    })),
  }));

  return (
    <ShoppingAssistantInterface
      userId={user.id}
      initialConversations={serializedConversations}
      hasProviders={models.length > 0}
      permissions={aiPermissions}
      models={models}
      memoryEnabled={dbUser?.assistantMemoryEnabled ?? false}
      memoryCount={memory.length}
      promptMode={dbUser?.assistantPromptMode ?? 'derlist'}
    />
  );
}
