import { Queue, Job, QueueEvents } from 'bullmq';
import Redis from 'ioredis';

// Redis connection
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

// Queue for document generation jobs
export const documentQueue = new Queue('document-generation', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: {
      age: 3600, // Keep completed jobs for 1 hour
      count: 100, // Keep last 100 completed jobs
    },
    removeOnFail: {
      age: 86400, // Keep failed jobs for 24 hours
    },
  },
});

// Queue events for monitoring
export const queueEvents = new QueueEvents('document-generation', {
  connection,
});

// Job data types
export interface DocumentGenerationJobData {
  jobId: string;
  templateId: string;
  mappingId: string;
  excelFilePath: string;
  headerRowNumber?: number;
  outputFormat: 'docx' | 'pdf';
  templatePath: string;
  mappingConfig: Record<string, string>;
  excelData: {
    columns: string[];
    // Excel rows contain mixed-type cell values (strings, numbers, dates, etc.)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rows: Record<string, any>[];
    rowCount: number;
  };
}

// Add job to queue
export async function addDocumentGenerationJob(
  data: DocumentGenerationJobData
): Promise<Job<DocumentGenerationJobData>> {
  const job = await documentQueue.add('generate-documents', data, {
    jobId: data.jobId,
  });

  return job;
}

// Get job status
export async function getJobStatus(jobId: string) {
  const job = await documentQueue.getJob(jobId);

  if (!job) {
    return null;
  }

  const state = await job.getState();
  const progress = job.progress;

  return {
    id: job.id,
    state,
    progress,
    data: job.data,
    returnvalue: job.returnvalue,
    failedReason: job.failedReason,
    processedOn: job.processedOn,
    finishedOn: job.finishedOn,
  };
}

// Get queue statistics
export async function getQueueStats() {
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    documentQueue.getWaitingCount(),
    documentQueue.getActiveCount(),
    documentQueue.getCompletedCount(),
    documentQueue.getFailedCount(),
    documentQueue.getDelayedCount(),
  ]);

  return {
    waiting,
    active,
    completed,
    failed,
    delayed,
    total: waiting + active + completed + failed + delayed,
  };
}

// Clean old jobs
export async function cleanOldJobs() {
  await documentQueue.clean(3600000, 100, 'completed'); // 1 hour
  await documentQueue.clean(86400000, 50, 'failed'); // 24 hours
}

// Pause/Resume queue
export async function pauseQueue() {
  await documentQueue.pause();
}

export async function resumeQueue() {
  await documentQueue.resume();
}

// Close connections (for graceful shutdown)
export async function closeQueue() {
  await documentQueue.close();
  await queueEvents.close();
  await connection.quit();
}
