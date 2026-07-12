CREATE TYPE "HermesDraftProvider" AS ENUM ('SYSTEM', 'OLLAMA', 'EXTERNAL');

ALTER TABLE "organizations"
ADD COLUMN "hermesDraftProvider" "HermesDraftProvider" NOT NULL DEFAULT 'SYSTEM';

ALTER TABLE "hermes_decisions"
ADD COLUMN "draftFallbackUsed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "draftLatencyMs" INTEGER,
ADD COLUMN "draftPromptVersion" TEXT NOT NULL DEFAULT 'hermes-draft-v1',
ADD COLUMN "draftErrorCode" TEXT;

CREATE TABLE "hermes_ai_usage" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "provider" "HermesDraftProvider" NOT NULL,
  "usageDate" TEXT NOT NULL,
  "requests" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hermes_ai_usage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "hermes_ai_usage_organizationId_provider_usageDate_key"
ON "hermes_ai_usage"("organizationId", "provider", "usageDate");
CREATE INDEX "hermes_ai_usage_organizationId_usageDate_idx"
ON "hermes_ai_usage"("organizationId", "usageDate");

ALTER TABLE "hermes_ai_usage"
ADD CONSTRAINT "hermes_ai_usage_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "organizations"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
