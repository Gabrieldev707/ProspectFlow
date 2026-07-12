import { Worker, type Job, type Processor } from "bullmq";
import { loadEnv } from "@prospectflow/config";
import {
  disconnectPrisma,
  getPrisma,
  markJobCompleted,
  markJobFailed,
  markJobRetrying,
  markJobRunning
} from "@prospectflow/database";
import { QUEUES, type QueueName } from "@prospectflow/shared";
import { logger } from "./lib/logger.js";
import { closeRedisConnection, getRedisConnection } from "./lib/redis.js";
import { processCompanyDiscovery } from "./processors/company-discovery.js";
import { processCompanyEnrichment } from "./processors/company-enrichment.js";
import { processOpportunityScoring } from "./processors/opportunity-scoring.js";
import { processRadarScan } from "./processors/radar-scan.js";
import { processSearchFinalization } from "./processors/search-finalization.js";
import { processWebsiteAnalysis } from "./processors/website-analysis.js";
import { closeProducerQueues } from "./queues.js";

loadEnv();

interface WorkerSpec {
  queue: QueueName;
  concurrency: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  processor: Processor<any, void, string>;
}

const specs: WorkerSpec[] = [
  { queue: QUEUES.COMPANY_DISCOVERY, concurrency: 2, processor: processCompanyDiscovery },
  { queue: QUEUES.COMPANY_ENRICHMENT, concurrency: 5, processor: processCompanyEnrichment },
  { queue: QUEUES.WEBSITE_ANALYSIS, concurrency: 3, processor: processWebsiteAnalysis },
  { queue: QUEUES.OPPORTUNITY_SCORING, concurrency: 8, processor: processOpportunityScoring },
  { queue: QUEUES.SEARCH_FINALIZATION, concurrency: 2, processor: processSearchFinalization },
  { queue: QUEUES.MARKET_RADAR_SCAN, concurrency: 1, processor: processRadarScan }
];

function wrapProcessor(
  queue: QueueName,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  processor: Processor<any, void, string>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Processor<any, void, string> {
  return async (job: Job, token?: string) => {
    const prisma = getPrisma();
    const startedAt = Date.now();
    const jobId = job.id ?? "";

    await markJobRunning(prisma, queue, jobId);
    logger.info(
      { queue, jobId, attempt: job.attemptsMade + 1, data: job.data },
      "job started"
    );

    try {
      const result = await processor(job, token);
      await markJobCompleted(prisma, queue, jobId);
      logger.info(
        { queue, jobId, duration: Date.now() - startedAt, status: "completed" },
        "job completed"
      );
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const attempt = job.attemptsMade + 1;
      const maxAttempts = job.opts.attempts ?? 1;
      const willRetry = attempt < maxAttempts;
      if (willRetry) await markJobRetrying(prisma, queue, jobId, message);
      else await markJobFailed(prisma, queue, jobId, message);
      logger.error(
        {
          queue,
          jobId,
          attempt,
          willRetry,
          duration: Date.now() - startedAt,
          error: message
        },
        "job failed"
      );
      throw error;
    }
  };
}

const workers: Worker[] = specs.map(
  (spec) =>
    new Worker(spec.queue, wrapProcessor(spec.queue, spec.processor), {
      connection: getRedisConnection(),
      concurrency: spec.concurrency
    })
);

for (const worker of workers) {
  worker.on("failed", (job, error) => {
    logger.error(
      { queue: worker.name, jobId: job?.id, error: error.message },
      "worker job failed event"
    );
  });
  worker.on("error", (error) => {
    logger.error({ queue: worker.name, error: error.message }, "worker error");
  });
}

logger.info(
  { queues: specs.map((spec) => spec.queue) },
  "ProspectFlow worker started"
);

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "shutting down worker");
  await Promise.all(workers.map((worker) => worker.close()));
  await closeProducerQueues();
  closeRedisConnection();
  await disconnectPrisma();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
