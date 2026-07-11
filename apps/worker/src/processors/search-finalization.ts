import { type Job } from "bullmq";
import { getPrisma } from "@prospectflow/database";
import { type SearchFinalizationJobData } from "@prospectflow/shared";
import { logger } from "../lib/logger.js";

/** Stage 5: mark the search as completed (spec section 17). */
export async function processSearchFinalization(
  job: Job<SearchFinalizationJobData>
): Promise<void> {
  const prisma = getPrisma();
  const { searchId, organizationId } = job.data;

  const search = await prisma.search.findFirst({
    where: { id: searchId, organizationId }
  });

  if (!search) {
    logger.warn({ searchId }, "finalization: search not found");
    return;
  }

  if (search.status === "CANCELLED") {
    logger.info({ searchId }, "finalization: search was cancelled");
    return;
  }

  await prisma.search.update({
    where: { id: searchId },
    data: {
      status: "COMPLETED",
      finishedAt: new Date(),
      processedCompanies: search.totalCompanies
    }
  });

  logger.info(
    { searchId, totalCompanies: search.totalCompanies },
    "finalization: search completed"
  );
}
