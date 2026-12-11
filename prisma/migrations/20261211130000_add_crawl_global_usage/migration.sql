-- Daily Crawl4AI API usage across all accounts. One row per UTC day.

CREATE TABLE "crawl_global_usage" (
  "day" DATE NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "crawl_global_usage_pkey" PRIMARY KEY ("day")
);
