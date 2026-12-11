-- Daily Crawl4AI API usage. One row per user per UTC day.

CREATE TABLE "crawl_usage" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "day" DATE NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "crawl_usage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "crawl_usage_userId_day_key" ON "crawl_usage"("userId", "day");
CREATE INDEX "crawl_usage_day_idx" ON "crawl_usage"("day");

ALTER TABLE "crawl_usage"
  ADD CONSTRAINT "crawl_usage_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
