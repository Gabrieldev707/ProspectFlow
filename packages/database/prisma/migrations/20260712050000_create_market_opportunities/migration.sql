-- CreateTable
CREATE TABLE "market_opportunities" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "companiesFound" INTEGER NOT NULL,
  "companiesWithContact" INTEGER NOT NULL,
  "companiesWithWhatsapp" INTEGER NOT NULL,
  "companiesWithPhone" INTEGER NOT NULL,
  "companiesWithInstagram" INTEGER NOT NULL,
  "websitesFound" INTEGER NOT NULL,
  "websitesNotFoundAfterSearch" INTEGER NOT NULL,
  "websitesUnknown" INTEGER NOT NULL,
  "websitesInaccessible" INTEGER NOT NULL,
  "websitesJsRenderRequired" INTEGER NOT NULL,
  "weakWebsites" INTEGER NOT NULL,
  "contactCoverage" DOUBLE PRECISION NOT NULL,
  "confirmedDigitalGap" DOUBLE PRECISION NOT NULL,
  "marketDensity" INTEGER NOT NULL,
  "opportunityScore" INTEGER NOT NULL,
  "confidenceScore" INTEGER NOT NULL,
  "confidenceLevel" "ConfidenceLevel" NOT NULL,
  "sampleSize" INTEGER NOT NULL,
  "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "market_opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "market_opportunities_organizationId_city_opportunityScore_idx"
ON "market_opportunities"("organizationId", "city", "opportunityScore" DESC);

-- AddForeignKey
ALTER TABLE "market_opportunities"
ADD CONSTRAINT "market_opportunities_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
