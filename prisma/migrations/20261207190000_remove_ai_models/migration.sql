-- Remove the remaining AI-only storage from DerList.
--
-- Nothing is deleted here. AI tables are moved into the "legacy_ai" schema and
-- the AI/assistant columns on "users" are snapshotted there before the columns
-- are dropped. Verify the archived rows, then drop the schema manually:
--
--   DROP SCHEMA legacy_ai CASCADE;
--
-- The application no longer reads or writes any of these objects.

CREATE SCHEMA IF NOT EXISTS "legacy_ai";

-- Snapshot only users that actually have AI data: nullable columns are null,
-- the memory flag is false, and the prompt mode is the old default otherwise.
CREATE TABLE "legacy_ai"."users_ai_columns" AS
SELECT
  "id",
  "aiProviderId",
  "aiProviderConfig",
  "assistantMemory",
  "assistantMemoryEnabled",
  "assistantPromptMode",
  "assistantCustomPrompt"
FROM "users"
WHERE "aiProviderId" IS NOT NULL
   OR "aiProviderConfig" IS NOT NULL
   OR "assistantMemory" IS NOT NULL
   OR "assistantMemoryEnabled" = true
   OR "assistantPromptMode" <> 'derlist'
   OR "assistantCustomPrompt" IS NOT NULL;

ALTER TABLE "users"
  DROP COLUMN "aiProviderId",
  DROP COLUMN "aiProviderConfig",
  DROP COLUMN "assistantMemory",
  DROP COLUMN "assistantMemoryEnabled",
  DROP COLUMN "assistantPromptMode",
  DROP COLUMN "assistantCustomPrompt";

-- Move whole tables instead of dropping them.
ALTER TABLE "shopping_messages" SET SCHEMA "legacy_ai";
ALTER TABLE "shopping_conversations" SET SCHEMA "legacy_ai";
ALTER TABLE "user_ai_providers" SET SCHEMA "legacy_ai";
ALTER TABLE "user_vision_providers" SET SCHEMA "legacy_ai";
