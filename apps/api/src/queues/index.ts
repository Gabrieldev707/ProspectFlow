import { Queue } from "bullmq";
import IORedis from "ioredis";
import { loadEnv } from "@prospectflow/config";
import {
  JOB_DEFAULTS,
  QUEUES,
  type CompanyDiscoveryJobData,
  type OpportunityScoringJobData,
  type QueueName,
  type WebsiteAnalysisJobData
} from "@prospectflow/shared";

/**
 * Queue producers used by the API. Consumers live in apps/worker.
 */

let connection: IORedis | null = null;
const queues = new Map<QueueName, Queue>();

function getConnection(): IORedis {
  if (!connection) {
    const env = loadEnv();
    connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  }
  return connection;
}

export function getQueue(name: QueueName): Queue {
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: getConnection(),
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

export async function enqueueCompanyDiscovery(
  data: CompanyDiscoveryJobData
): Promise<string> {
  const job = await getQueue(QUEUES.COMPANY_DISCOVERY).add("discover", data, {
    jobId: `discovery_${data.searchId}_${Date.now()}`
  });
  return job.id ?? "";
}

export async function enqueueWebsiteAnalysis(
  data: WebsiteAnalysisJobData
): Promise<string> {
  const job = await getQueue(QUEUES.WEBSITE_ANALYSIS).add("analyze", data, {
    jobId: `website_${data.companyId}_${Date.now()}`
  });
  return job.id ?? "";
}

export async function enqueueOpportunityScoring(
  data: OpportunityScoringJobData
): Promise<string> {
  const job = await getQueue(QUEUES.OPPORTUNITY_SCORING).add("score", data, {
    jobId: `scoring_${data.companyId}_${Date.now()}`
  });
  return job.id ?? "";
}

export async function closeQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((queue) => queue.close()));
  queues.clear();
  if (connection) {
    connection.disconnect();
    connection = null;
  }
}
