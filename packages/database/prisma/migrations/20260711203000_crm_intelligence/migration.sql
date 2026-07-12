-- Backfill operational intelligence for records created before CRM milestones
-- and score metadata were introduced by the preceding schema migration.

UPDATE "companies" AS company
SET "lastAnalyzedAt" = analysis."analyzedAt"
FROM (
  SELECT "companyId", MAX("analyzedAt") AS "analyzedAt"
  FROM "website_analyses"
  WHERE "analyzedAt" IS NOT NULL
  GROUP BY "companyId"
) AS analysis
WHERE company."id" = analysis."companyId";

UPDATE "opportunities"
SET
  "contactedAt" = CASE
    WHEN "status" IN ('CONTACTED', 'REPLIED', 'MEETING', 'PROPOSAL', 'WON', 'LOST')
      THEN "updatedAt" ELSE NULL END,
  "repliedAt" = CASE
    WHEN "status" IN ('REPLIED', 'MEETING', 'PROPOSAL', 'WON')
      THEN "updatedAt" ELSE NULL END,
  "meetingAt" = CASE
    WHEN "status" IN ('MEETING', 'PROPOSAL', 'WON')
      THEN "updatedAt" ELSE NULL END,
  "proposalAt" = CASE
    WHEN "status" IN ('PROPOSAL', 'WON')
      THEN "updatedAt" ELSE NULL END,
  "wonAt" = CASE WHEN "status" = 'WON' THEN "updatedAt" ELSE NULL END,
  "lostAt" = CASE WHEN "status" = 'LOST' THEN "updatedAt" ELSE NULL END;

UPDATE "opportunities" AS opportunity
SET "lastActivityAt" = activity."createdAt"
FROM (
  SELECT "opportunityId", MAX("createdAt") AS "createdAt"
  FROM "crm_activities"
  GROUP BY "opportunityId"
) AS activity
WHERE opportunity."id" = activity."opportunityId";

UPDATE "opportunities" AS opportunity
SET "lastContactAt" = COALESCE(activity."createdAt", opportunity."contactedAt")
FROM (
  SELECT "opportunityId", MAX("createdAt") AS "createdAt"
  FROM "crm_activities"
  WHERE "type" IN ('CALL', 'WHATSAPP', 'EMAIL', 'INSTAGRAM', 'LINKEDIN', 'MEETING')
  GROUP BY "opportunityId"
) AS activity
WHERE opportunity."id" = activity."opportunityId";

UPDATE "opportunities"
SET "lastContactAt" = "contactedAt"
WHERE "lastContactAt" IS NULL AND "contactedAt" IS NOT NULL;
