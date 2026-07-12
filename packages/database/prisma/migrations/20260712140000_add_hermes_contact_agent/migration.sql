CREATE TYPE "HermesPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE "HermesActionType" AS ENUM ('CONTACT', 'FOLLOW_UP', 'RESEARCH', 'WAIT', 'ARCHIVE');
CREATE TYPE "HermesChannel" AS ENUM ('WHATSAPP', 'EMAIL', 'INSTAGRAM', 'PHONE');
CREATE TYPE "ApprovalActionType" AS ENUM ('SEND_MESSAGE', 'SEND_FOLLOW_UP', 'CHANGE_STATUS', 'CREATE_PROPOSAL', 'APPLY_DISCOUNT');
CREATE TYPE "ApprovalRiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');
CREATE TYPE "AgentExecutionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED');

CREATE TABLE "hermes_decisions" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "opportunityId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "priority" "HermesPriority" NOT NULL DEFAULT 'MEDIUM',
  "recommendedAction" "HermesActionType" NOT NULL,
  "recommendedChannel" "HermesChannel" NOT NULL,
  "recommendedService" TEXT NOT NULL,
  "alternativeServices" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "suggestedPriceMin" DECIMAL(10,2),
  "suggestedPriceMax" DECIMAL(10,2),
  "priceConfidence" TEXT,
  "priceAssumptions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "approachTone" TEXT NOT NULL,
  "mainArgument" TEXT NOT NULL,
  "messageDraft" TEXT NOT NULL,
  "followUpDraft" TEXT,
  "risks" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "contextSnapshot" JSONB NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'QWEN',
  "model" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "hermes_decisions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "approval_requests" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "decisionId" TEXT NOT NULL,
  "opportunityId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "actionType" "ApprovalActionType" NOT NULL,
  "summary" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "approvedPayload" JSONB,
  "riskLevel" "ApprovalRiskLevel" NOT NULL DEFAULT 'LOW',
  "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "rejectionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "rejectedAt" TIMESTAMP(3),
  CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_executions" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "decisionId" TEXT NOT NULL,
  "approvalId" TEXT,
  "opportunityId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "actionType" TEXT NOT NULL,
  "status" "AgentExecutionStatus" NOT NULL DEFAULT 'PENDING',
  "executedChannel" "HermesChannel",
  "errorMessage" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "agent_executions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "approval_requests_decisionId_key" ON "approval_requests"("decisionId");
CREATE INDEX "hermes_decisions_organizationId_opportunityId_idx" ON "hermes_decisions"("organizationId", "opportunityId");
CREATE INDEX "hermes_decisions_companyId_idx" ON "hermes_decisions"("companyId");
CREATE INDEX "approval_requests_organizationId_status_idx" ON "approval_requests"("organizationId", "status");
CREATE INDEX "approval_requests_opportunityId_idx" ON "approval_requests"("opportunityId");
CREATE INDEX "agent_executions_organizationId_opportunityId_idx" ON "agent_executions"("organizationId", "opportunityId");
CREATE INDEX "agent_executions_status_idx" ON "agent_executions"("status");

ALTER TABLE "hermes_decisions" ADD CONSTRAINT "hermes_decisions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hermes_decisions" ADD CONSTRAINT "hermes_decisions_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hermes_decisions" ADD CONSTRAINT "hermes_decisions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "hermes_decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_executions" ADD CONSTRAINT "agent_executions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_executions" ADD CONSTRAINT "agent_executions_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_executions" ADD CONSTRAINT "agent_executions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_executions" ADD CONSTRAINT "agent_executions_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "hermes_decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_executions" ADD CONSTRAINT "agent_executions_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "approval_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
