-- CreateEnum
CREATE TYPE "SearchDataSource" AS ENUM ('GOOGLE_PLACES', 'MOCK', 'IMPORTED');

-- AlterTable
ALTER TABLE "credit_transactions" ADD COLUMN     "idempotencyKey" TEXT;

-- AlterTable
ALTER TABLE "searches" ADD COLUMN     "collectedAt" TIMESTAMP(3),
ADD COLUMN     "dataSource" "SearchDataSource" NOT NULL DEFAULT 'GOOGLE_PLACES',
ADD COLUMN     "errorCode" TEXT,
ADD COLUMN     "isDemoData" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "providerCostEstimate" DECIMAL(12,6),
ADD COLUMN     "providerMetadata" JSONB,
ADD COLUMN     "providerName" TEXT NOT NULL DEFAULT 'google',
ADD COLUMN     "providerRequestId" TEXT,
ALTER COLUMN "maxResults" SET DEFAULT 60;

-- CreateIndex
CREATE UNIQUE INDEX "credit_transactions_idempotencyKey_key" ON "credit_transactions"("idempotencyKey");

-- Backfill: todas as pesquisas anteriores a esta migration vieram do provider
-- mock e devem ser marcadas como dados de demonstração (fora dos insights).
UPDATE "searches"
SET "dataSource" = 'MOCK',
    "providerName" = 'mock',
    "isDemoData" = true;
