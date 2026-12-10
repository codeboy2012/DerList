-- Price and stock alerts, in-app notifications, purchase details, item
-- decisions, saved searches, personal API tokens and outbound webhooks.

CREATE TYPE "ItemDecision" AS ENUM ('UNDECIDED', 'BUY', 'WAIT', 'SKIP');
CREATE TYPE "NotificationType" AS ENUM ('PRICE_DROP', 'BACK_IN_STOCK', 'SYSTEM');

ALTER TABLE "wishlist_items"
  ADD COLUMN "purchasePrice" DECIMAL(10, 2),
  ADD COLUMN "purchaseRetailer" TEXT,
  ADD COLUMN "returnBy" TIMESTAMP(3),
  ADD COLUMN "warrantyUntil" TIMESTAMP(3),
  ADD COLUMN "decision" "ItemDecision" NOT NULL DEFAULT 'UNDECIDED',
  ADD COLUMN "decisionNote" TEXT,
  ADD COLUMN "decidedAt" TIMESTAMP(3);

CREATE TABLE "product_alerts" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "userId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "targetPrice" DECIMAL(10, 2),
  "trackPrice" BOOLEAN NOT NULL DEFAULT true,
  "trackStock" BOOLEAN NOT NULL DEFAULT true,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastNotifiedAt" TIMESTAMP(3),
  CONSTRAINT "product_alerts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_alerts_userId_productId_key"
  ON "product_alerts"("userId", "productId");
CREATE INDEX "product_alerts_productId_active_idx"
  ON "product_alerts"("productId", "active");
CREATE INDEX "product_alerts_userId_idx" ON "product_alerts"("userId");

ALTER TABLE "product_alerts"
  ADD CONSTRAINT "product_alerts_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_alerts"
  ADD CONSTRAINT "product_alerts_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "notifications" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM',
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT,
  "href" TEXT,
  "readAt" TIMESTAMP(3),
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notifications_userId_readAt_idx" ON "notifications"("userId", "readAt");
CREATE INDEX "notifications_userId_createdAt_idx" ON "notifications"("userId", "createdAt");

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "saved_searches" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "userId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "query" TEXT NOT NULL,
  "filters" TEXT,
  CONSTRAINT "saved_searches_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "saved_searches_userId_createdAt_idx"
  ON "saved_searches"("userId", "createdAt");

ALTER TABLE "saved_searches"
  ADD CONSTRAINT "saved_searches_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "api_tokens" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "tokenPrefix" TEXT NOT NULL,
  "lastUsedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "api_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "api_tokens_tokenHash_key" ON "api_tokens"("tokenHash");
CREATE INDEX "api_tokens_userId_idx" ON "api_tokens"("userId");

ALTER TABLE "api_tokens"
  ADD CONSTRAINT "api_tokens_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "webhooks" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "userId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "secret" TEXT NOT NULL,
  "events" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastDeliveryAt" TIMESTAMP(3),
  "lastError" TEXT,
  CONSTRAINT "webhooks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "webhooks_userId_idx" ON "webhooks"("userId");

ALTER TABLE "webhooks"
  ADD CONSTRAINT "webhooks_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
