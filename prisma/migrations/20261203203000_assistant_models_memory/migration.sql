-- Per-conversation model selection
ALTER TABLE "shopping_conversations" ADD COLUMN "providerConfigId" TEXT;
ALTER TABLE "shopping_conversations" ADD COLUMN "model" TEXT;

-- Opt-in assistant memory and per-account prompt mode
ALTER TABLE "users" ADD COLUMN "assistantMemory" JSONB;
ALTER TABLE "users" ADD COLUMN "assistantMemoryEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "assistantPromptMode" TEXT NOT NULL DEFAULT 'derlist';
ALTER TABLE "users" ADD COLUMN "assistantCustomPrompt" TEXT;
