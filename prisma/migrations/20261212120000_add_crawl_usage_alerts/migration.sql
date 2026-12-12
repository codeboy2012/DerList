-- Durable owner alerts for shared Crawl4AI usage thresholds.

CREATE TABLE "crawl_usage_alerts" (
  "id" TEXT NOT NULL,
  "day" DATE NOT NULL,
  "threshold" INTEGER NOT NULL,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "crawl_usage_alerts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "crawl_usage_alerts_day_threshold_key" ON "crawl_usage_alerts"("day", "threshold");
