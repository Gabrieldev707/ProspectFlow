-- CreateTable
CREATE TABLE "company_external_mappings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_external_mappings_pkey" PRIMARY KEY ("id")
);

-- Backfill every legacy provider identity before making the old columns optional.
INSERT INTO "company_external_mappings" (
    "id",
    "organizationId",
    "companyId",
    "provider",
    "externalId",
    "firstSeenAt",
    "lastSeenAt",
    "createdAt",
    "updatedAt"
)
SELECT
    'legacy_' || md5("id" || ':' || "externalProvider" || ':' || "externalId"),
    "organizationId",
    "id",
    "externalProvider",
    "externalId",
    "createdAt",
    "updatedAt",
    "createdAt",
    "updatedAt"
FROM "companies";

-- CreateIndex
CREATE UNIQUE INDEX "company_external_mappings_organizationId_provider_externalId_key"
ON "company_external_mappings"("organizationId", "provider", "externalId");

-- CreateIndex
CREATE INDEX "company_external_mappings_companyId_idx"
ON "company_external_mappings"("companyId");

-- AddForeignKey
ALTER TABLE "company_external_mappings"
ADD CONSTRAINT "company_external_mappings_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_external_mappings"
ADD CONSTRAINT "company_external_mappings_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "companies"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- DropIndex
DROP INDEX "companies_organizationId_externalProvider_externalId_key";

-- AlterTable
ALTER TABLE "companies"
ALTER COLUMN "externalProvider" DROP NOT NULL,
ALTER COLUMN "externalId" DROP NOT NULL;
