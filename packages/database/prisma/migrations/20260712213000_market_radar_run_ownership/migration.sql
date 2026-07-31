ALTER TABLE "market_opportunities"
ADD COLUMN "runToken" TEXT;

CREATE INDEX "market_opportunities_organizationId_runToken_idx"
ON "market_opportunities"("organizationId", "runToken");
