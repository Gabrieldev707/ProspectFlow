import { Prisma, type JobStatus, type PrismaClient } from "@prisma/client";

/**
 * JobRecord helpers shared by api (creation) and worker (status updates).
 * Records mirror BullMQ jobs so the UI can display progress without
 * talking to Redis.
 */

export async function upsertJobRecord(
  prisma: PrismaClient,
  params: {
    queue: string;
    jobId: string;
    type: string;
    organizationId?: string | null;
    payload?: Prisma.InputJsonValue;
  }
): Promise<void> {
  await prisma.jobRecord.upsert({
    where: { queue_jobId: { queue: params.queue, jobId: params.jobId } },
    create: {
      queue: params.queue,
      jobId: params.jobId,
      type: params.type,
      organizationId: params.organizationId ?? null,
      payloadJson: params.payload,
      status: "PENDING"
    },
    update: {
      status: "PENDING",
      errorMessage: null,
      finishedAt: null
    }
  });
}

export async function markJobRunning(
  prisma: PrismaClient,
  queue: string,
  jobId: string
): Promise<void> {
  await updateJob(prisma, queue, jobId, {
    status: "RUNNING",
    startedAt: new Date()
  });
}

export async function markJobCompleted(
  prisma: PrismaClient,
  queue: string,
  jobId: string,
  result?: Prisma.InputJsonValue
): Promise<void> {
  await updateJob(prisma, queue, jobId, {
    status: "COMPLETED",
    progress: 100,
    resultJson: result,
    finishedAt: new Date()
  });
}

export async function markJobFailed(
  prisma: PrismaClient,
  queue: string,
  jobId: string,
  errorMessage: string
): Promise<void> {
  await updateJob(prisma, queue, jobId, {
    status: "FAILED",
    errorMessage: errorMessage.slice(0, 2000),
    finishedAt: new Date()
  });
}

export async function setJobProgress(
  prisma: PrismaClient,
  queue: string,
  jobId: string,
  progress: number
): Promise<void> {
  await updateJob(prisma, queue, jobId, { progress: Math.min(100, Math.max(0, progress)) });
}

async function updateJob(
  prisma: PrismaClient,
  queue: string,
  jobId: string,
  data: {
    status?: JobStatus;
    progress?: number;
    resultJson?: Prisma.InputJsonValue;
    errorMessage?: string | null;
    startedAt?: Date;
    finishedAt?: Date | null;
  }
): Promise<void> {
  try {
    await prisma.jobRecord.update({
      where: { queue_jobId: { queue, jobId } },
      data
    });
  } catch (error) {
    // Only "record not found" is expected (jobs enqueued outside the API are
    // not tracked). Anything else is surfaced so a transient DB failure does
    // not silently leave a JobRecord stuck in RUNNING.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return;
    }
    console.error(
      `job-records: failed to update ${queue}/${jobId}:`,
      error instanceof Error ? error.message : error
    );
  }
}
