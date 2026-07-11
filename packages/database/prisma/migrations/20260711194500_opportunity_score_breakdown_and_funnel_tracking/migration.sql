-- CreateEnum
CREATE TYPE "ConfidenceLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "lastAnalyzedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "opportunities" ADD COLUMN     "contactedAt" TIMESTAMP(3),
ADD COLUMN     "lastActivityAt" TIMESTAMP(3),
ADD COLUMN     "lastContactAt" TIMESTAMP(3),
ADD COLUMN     "lostAt" TIMESTAMP(3),
ADD COLUMN     "lostReason" TEXT,
ADD COLUMN     "meetingAt" TIMESTAMP(3),
ADD COLUMN     "proposalAt" TIMESTAMP(3),
ADD COLUMN     "recommendationAlternativesJson" JSONB,
ADD COLUMN     "recommendationConfidence" "ConfidenceLevel" NOT NULL DEFAULT 'LOW',
ADD COLUMN     "recommendationMissingDataJson" JSONB,
ADD COLUMN     "recommendationReasonsJson" JSONB,
ADD COLUMN     "repliedAt" TIMESTAMP(3),
ADD COLUMN     "scoreBreakdownJson" JSONB,
ADD COLUMN     "scoreConfidence" "ConfidenceLevel" NOT NULL DEFAULT 'LOW',
ADD COLUMN     "scoreConfidenceReason" TEXT,
ADD COLUMN     "scoreMissingDataJson" JSONB,
ADD COLUMN     "scoreNegativePoints" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "scorePositivePoints" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "wonAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "companies_organizationId_district_idx" ON "companies"("organizationId", "district");

-- CreateIndex
CREATE INDEX "companies_organizationId_category_idx" ON "companies"("organizationId", "category");

-- CreateIndex
CREATE INDEX "companies_organizationId_businessStatus_idx" ON "companies"("organizationId", "businessStatus");

-- CreateIndex
CREATE INDEX "companies_organizationId_rating_idx" ON "companies"("organizationId", "rating");

-- CreateIndex
CREATE INDEX "companies_organizationId_createdAt_idx" ON "companies"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "companies_organizationId_lastAnalyzedAt_idx" ON "companies"("organizationId", "lastAnalyzedAt");

-- CreateIndex
CREATE INDEX "crm_activities_organizationId_scheduledAt_completedAt_idx" ON "crm_activities"("organizationId", "scheduledAt", "completedAt");

-- CreateIndex
CREATE INDEX "opportunities_organizationId_priority_idx" ON "opportunities"("organizationId", "priority");

-- CreateIndex
CREATE INDEX "opportunities_organizationId_scoreConfidence_idx" ON "opportunities"("organizationId", "scoreConfidence");

-- CreateIndex
CREATE INDEX "opportunities_organizationId_recommendedService_idx" ON "opportunities"("organizationId", "recommendedService");

-- CreateIndex
CREATE INDEX "opportunities_organizationId_favorite_idx" ON "opportunities"("organizationId", "favorite");

-- CreateIndex
CREATE INDEX "opportunities_organizationId_lastActivityAt_idx" ON "opportunities"("organizationId", "lastActivityAt");

-- CreateIndex
CREATE INDEX "opportunities_organizationId_lastContactAt_idx" ON "opportunities"("organizationId", "lastContactAt");

