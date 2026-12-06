/**
 * GET/PATCH /api/assistant/settings
 *
 * Per-account assistant preferences: opt-in memory, which system prompt to use
 * (DerList, minimal, or the user's own), and the memory itself. Never global.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

const PROMPT_MODES = ['derlist', 'minimal', 'custom'] as const;
const MAX_FACTS = 40;
const MAX_FACT_LENGTH = 300;
const MAX_CUSTOM_PROMPT = 5000;

function cleanFacts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value
    .filter((fact): fact is string => typeof fact === 'string')
    .map((fact) => fact.trim().replace(/\s+/g, ' '))
    .filter((fact) => {
      const key = fact.toLowerCase();
      if (fact.length < 3 || fact.length > MAX_FACT_LENGTH || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_FACTS);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      assistantMemory: true,
      assistantMemoryEnabled: true,
      assistantPromptMode: true,
      assistantCustomPrompt: true,
    },
  });

  return NextResponse.json(
    {
      success: true,
      memoryEnabled: dbUser?.assistantMemoryEnabled ?? false,
      memory: cleanFacts(dbUser?.assistantMemory),
      promptMode: dbUser?.assistantPromptMode ?? 'derlist',
      customPrompt: dbUser?.assistantCustomPrompt ?? '',
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: {
    memoryEnabled?: unknown;
    memory?: unknown;
    promptMode?: unknown;
    customPrompt?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const data: {
    assistantMemoryEnabled?: boolean;
    assistantMemory?: string[];
    assistantPromptMode?: string;
    assistantCustomPrompt?: string | null;
  } = {};

  if (typeof body.memoryEnabled === 'boolean') {
    data.assistantMemoryEnabled = body.memoryEnabled;
  }

  if (body.memory !== undefined) {
    if (!Array.isArray(body.memory)) {
      return NextResponse.json({ error: 'memory must be an array' }, { status: 400 });
    }
    data.assistantMemory = cleanFacts(body.memory);
  }

  if (body.promptMode !== undefined) {
    if (
      typeof body.promptMode !== 'string' ||
      !PROMPT_MODES.includes(body.promptMode as (typeof PROMPT_MODES)[number])
    ) {
      return NextResponse.json({ error: 'Invalid prompt mode' }, { status: 400 });
    }
    data.assistantPromptMode = body.promptMode;
  }

  if (body.customPrompt !== undefined) {
    if (typeof body.customPrompt !== 'string') {
      return NextResponse.json({ error: 'customPrompt must be text' }, { status: 400 });
    }
    const trimmed = body.customPrompt.trim();
    if (trimmed.length > MAX_CUSTOM_PROMPT) {
      return NextResponse.json(
        { error: `Custom prompt must be at most ${MAX_CUSTOM_PROMPT} characters` },
        { status: 400 }
      );
    }
    data.assistantCustomPrompt = trimmed || null;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data,
    select: {
      assistantMemory: true,
      assistantMemoryEnabled: true,
      assistantPromptMode: true,
      assistantCustomPrompt: true,
    },
  });

  return NextResponse.json(
    {
      success: true,
      memoryEnabled: updated.assistantMemoryEnabled,
      memory: cleanFacts(updated.assistantMemory),
      promptMode: updated.assistantPromptMode,
      customPrompt: updated.assistantCustomPrompt ?? '',
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
