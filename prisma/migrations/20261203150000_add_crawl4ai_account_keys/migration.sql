-- Per-account API keys for the shared self-hosted Crawl4AI crawler.
ALTER TABLE "users"
  ADD COLUMN "crawl4aiApiKey" TEXT,
  ADD COLUMN "crawl4aiApiKeyIv" TEXT,
  ADD COLUMN "crawl4aiApiKeyTag" TEXT,
  ADD COLUMN "crawl4aiApiKeyHash" TEXT,
  ADD COLUMN "crawl4aiApiKeyPrefix" TEXT,
  ADD COLUMN "crawl4aiApiKeyCreatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "users_crawl4aiApiKeyHash_key" ON "users"("crawl4aiApiKeyHash");
