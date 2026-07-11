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

/** Producers used by the worker itself to chain pipeline stages. */

const queues = new Map<QueueName, Queue>();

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

export async function enqueueEnrichment(data: CompanyEnrichmentJobData): Promise<void> {
  await getQueue(QUEUES.COMPANY_ENRICHMENT).add("enrich", data, {
    jobId: `enrich_${data.searchId}_${data.companyId}_${Date.now()}`
  });
}

export async function enqueueWebsiteAnalysis(
  data: WebsiteAnalysisJobData
): Promise<void> {
  await getQueue(QUEUES.WEBSITE_ANALYSIS).add("analyze", data, {
    jobId: `website_${data.searchId ?? "manual"}_${data.companyId}_${Date.now()}`
  });
}

export async function enqueueScoring(data: OpportunityScoringJobData): Promise<void> {
  await getQueue(QUEUES.OPPORTUNITY_SCORING).add("score", data, {
    jobId: `score_${data.searchId ?? "manual"}_${data.companyId}_${Date.now()}`
  });
}

export async function enqueueFinalization(
  data: SearchFinalizationJobData
): Promise<void> {
  await getQueue(QUEUES.SEARCH_FINALIZATION).add("finalize", data, {
    jobId: `finalize_${data.searchId}`
  });
}

export async function closeProducerQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((queue) => queue.close()));
  queues.clear();
}
