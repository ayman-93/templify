import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { DocumentGenerationJobData } from '@/lib/queue';
import { ProcessDocumentGenerationUseCase } from '@/core/use-cases/process-generation/process-generation.use-case';
import { StorageFactory } from '@/infrastructure/storage/storage-factory';
import { DocxProcessorAdapter } from '@/infrastructure/file-processors/docx-processor.adapter';
import { PdfProcessorAdapter } from '@/infrastructure/file-processors/pdf-processor.adapter';
import { JobRepository } from '@/infrastructure/repositories/job.repository';

// Redis connection for worker
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

/**
 * Process document generation jobs
 *
 * REFACTORED: Thin worker using Clean Architecture
 * - Delegates to ProcessDocumentGenerationUseCase
 * - Passes progress callback to use case
 * - Handles errors consistently
 *
 * Before: 310 lines of mixed concerns
 * After: ~80 lines of job handling only
 */
async function processDocumentGeneration(
  job: Job<DocumentGenerationJobData>
  // BullMQ job processor can return any value type
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  console.log(`[Worker] Processing job ${job.id}...`);

  try {
    // Create use case with dependencies
    const useCase = new ProcessDocumentGenerationUseCase(
      StorageFactory.create(),
      new DocxProcessorAdapter(),
      new PdfProcessorAdapter(),
      new JobRepository()
    );

    // Execute business logic with progress callback
    await useCase.execute(job.data, {
      onProgress: async (progress: number) => {
        await job.updateProgress(progress);
      },
    });

    console.log(`[Worker] Job ${job.id} completed successfully`);

    return {
      success: true,
      message: 'Documents generated successfully',
    };
  } catch (error) {
    console.error(`[Worker] Job ${job.id} failed:`, error);
    throw error; // BullMQ will handle retry logic
  }
}

// Create worker
export const documentGenerationWorker = new Worker(
  'document-generation',
  processDocumentGeneration,
  {
    connection,
    concurrency: 3, // Process up to 3 jobs concurrently
    limiter: {
      max: 10, // Max 10 jobs
      duration: 60000, // Per minute
    },
  }
);

// Worker event handlers
documentGenerationWorker.on('completed', (job) => {
  console.log(`[Worker] Job ${job.id} completed`);
});

documentGenerationWorker.on('failed', (job, err) => {
  console.error(`[Worker] Job ${job?.id} failed:`, err);
});

documentGenerationWorker.on('error', (err) => {
  console.error('[Worker] Worker error:', err);
});

documentGenerationWorker.on('stalled', (jobId) => {
  console.warn(`[Worker] Job ${jobId} stalled`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('[Worker] Received SIGTERM, shutting down gracefully...');
  await documentGenerationWorker.close();
  await connection.quit();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('[Worker] Received SIGINT, shutting down gracefully...');
  await documentGenerationWorker.close();
  await connection.quit();
  process.exit(0);
});

console.log('[Worker] Document generation worker started');

export default documentGenerationWorker;
