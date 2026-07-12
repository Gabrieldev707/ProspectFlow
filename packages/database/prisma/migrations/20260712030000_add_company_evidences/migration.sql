-- CreateEnum
CREATE TYPE "EvidenceField" AS ENUM (
  'WEBSITE', 'PHONE', 'WHATSAPP', 'EMAIL', 'INSTAGRAM', 'CNPJ', 'ADDRESS', 'BUSINESS_NAME'
);

-- CreateEnum
CREATE TYPE "EvidenceSource" AS ENUM (
  'GEOAPIFY', 'GOOGLE_PLACES', 'COMPANY_WEBSITE', 'SERPER', 'CNPJ_REGISTRY', 'MANUAL'
);

-- CreateEnum
CREATE TYPE "ExtractionMethod" AS ENUM (
  'API', 'JSON_LD', 'HTML_LINK', 'VISIBLE_TEXT', 'SEARCH_RESULT', 'MANUAL_INPUT'
);

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM (
  'CANDIDATE', 'ACCEPTED', 'REJECTED', 'REVIEW_REQUIRED', 'SUPERSEDED'
);

-- AlterTable
ALTER TABLE "companies" ADD COLUMN "cnpj" TEXT;

-- CreateTable
CREATE TABLE "company_evidences" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "searchId" TEXT,
  "runId" TEXT,
  "field" "EvidenceField" NOT NULL,
  "value" TEXT NOT NULL,
  "normalizedValue" TEXT NOT NULL,
  "source" "EvidenceSource" NOT NULL,
  "sourceUrl" TEXT,
  "sourceUrlHash" TEXT NOT NULL DEFAULT '',
  "providerRecordId" TEXT,
  "extractionMethod" "ExtractionMethod" NOT NULL,
  "confidence" "ConfidenceLevel" NOT NULL,
  "matchScore" INTEGER,
  "status" "EvidenceStatus" NOT NULL DEFAULT 'CANDIDATE',
  "metadata" JSONB,
  "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL,
  "occurrences" INTEGER NOT NULL DEFAULT 1,
  "acceptedAt" TIMESTAMP(3),
  "acceptedBy" TEXT,
  "rejectedAt" TIMESTAMP(3),
  "rejectedBy" TEXT,
  "rejectionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "company_evidences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_evidences_companyId_field_normalizedValue_source_sourceUrlHash_extractionMethod_key"
ON "company_evidences"("companyId", "field", "normalizedValue", "source", "sourceUrlHash", "extractionMethod");

-- CreateIndex
CREATE INDEX "company_evidences_companyId_field_status_idx"
ON "company_evidences"("companyId", "field", "status");

-- CreateIndex
CREATE INDEX "company_evidences_organizationId_status_idx"
ON "company_evidences"("organizationId", "status");

-- AddForeignKey
ALTER TABLE "company_evidences"
ADD CONSTRAINT "company_evidences_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_evidences"
ADD CONSTRAINT "company_evidences_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "companies"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_evidences"
ADD CONSTRAINT "company_evidences_searchId_fkey"
FOREIGN KEY ("searchId") REFERENCES "searches"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
