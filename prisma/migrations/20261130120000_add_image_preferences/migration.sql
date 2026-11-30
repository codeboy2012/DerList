-- Per-account product image handling.
ALTER TABLE "users" ADD COLUMN "autoRemoveBackground" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "mainImageOnly" BOOLEAN NOT NULL DEFAULT false;
