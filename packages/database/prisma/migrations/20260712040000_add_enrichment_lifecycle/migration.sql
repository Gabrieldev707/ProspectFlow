-- AlterEnum
ALTER TYPE "WebsiteAnalysisStatus" ADD VALUE 'JS_RENDER_REQUIRED';

-- CreateEnum
CREATE TYPE "WebsiteStatus" AS ENUM (
  'FOUND', 'UNKNOWN', 'NOT_FOUND_AFTER_SEARCH', 'INACCESSIBLE', 'JS_RENDER_REQUIRED'
);

-- CreateEnum
CREATE TYPE "EnrichmentStatus" AS ENUM (
  'PENDING', 'PARTIAL', 'COMPLETE', 'REVIEW_REQUIRED', 'FAILED'
);

-- AlterTable
ALTER TABLE "companies"
ADD COLUMN "websiteStatus" "WebsiteStatus" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN "enrichmentStatus" "EnrichmentStatus" NOT NULL DEFAULT 'PENDING';

-- Preserve the known progress of previously enriched records.
UPDATE "companies"
SET "enrichmentStatus" = 'PARTIAL'
WHERE "enrichedAt" IS NOT NULL;

-- CreateIndex
CREATE INDEX "companies_organizationId_enrichmentStatus_idx"
ON "companies"("organizationId", "enrichmentStatus");
