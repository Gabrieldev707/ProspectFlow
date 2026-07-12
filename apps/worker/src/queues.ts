import { Queue } from "bullmq";
import {
  JOB_DEFAULTS,
  QUEUES,
  type CompanyEnrichmentJobData,
  type OpportunityScoringJobData,
  type QueueName,
  type SearchFinalizationJobData,
  type WebsiteAnalysisJobData
} from "@prospectflow/shared";
import { getRedisConnection } from "./lib/redis.js";

/**
 * Producers used by the worker itself to chain pipeline stages.
 *
 * Job ids are deterministic WITHIN one search run (runToken = startedAt of
 * the run): a retried producer re-adds the same ids and BullMQ dedupes them,
 * preventing duplicate credit charges. A user-triggered re-run has a fresh
 * runToken, so its jobs are new. Ad-hoc jobs (no runToken) stay unique.
 */

const queues = new Map<QueueName, Queue>();

export function safeJobId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export function getQueue(name: QueueName): Queue {
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: JOB_DEFAULTS.MAX_ATTEMPTS,
        backoff: { type: "exponential", delay: JOB_DEFAULTS.BACKOFF_DELAY_MS },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 1000 }
      }
    });
    queues.set(name, queue);
  }
  return queue;
}

export async function enqueueEnrichmentBulk(
  items: CompanyEnrichmentJobData[]
): Promise<void> {
  if (items.length === 0) return;
  await getQueue(QUEUES.COMPANY_ENRICHMENT).addBulk(
    items.map((data) => ({
      name: "enrich",
      data,
      opts: {
        jobId: safeJobId(`enrich_${data.searchId}_${data.companyId}_${data.runToken ?? Date.now()}`)
      }
    }))
  );
}

export async function enqueueWebsiteAnalysis(
  data: WebsiteAnalysisJobData
): Promise<void> {
  await getQueue(QUEUES.WEBSITE_ANALYSIS).add("analyze", data, {
    jobId: safeJobId(`website_${data.searchId ?? "manual"}_${data.companyId}_${
      data.runToken ?? Date.now()
    }_${data.fallbackAttempted ? "fallback" : "initial"}`)
  });
}

export async function enqueueScoring(data: OpportunityScoringJobData): Promise<void> {
  await getQueue(QUEUES.OPPORTUNITY_SCORING).add("score", data, {
    jobId: safeJobId(`score_${data.searchId ?? "manual"}_${data.companyId}_${
      data.runToken ?? Date.now()
    }`)
  });
}

export async function enqueueFinalization(
  data: SearchFinalizationJobData
): Promise<void> {
  await getQueue(QUEUES.SEARCH_FINALIZATION).add("finalize", data, {
    jobId: safeJobId(`finalize_${data.searchId}_${data.runToken ?? "run"}`)
  });
}

export async function closeProducerQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((queue) => queue.close()));
  queues.clear();
}
