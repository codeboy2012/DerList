-- Background removal is now on by default for every account.
ALTER TABLE "users" ALTER COLUMN "autoRemoveBackground" SET DEFAULT true;

-- Turn it on for accounts created while the old default was false.
UPDATE "users" SET "autoRemoveBackground" = true WHERE "autoRemoveBackground" = false;
