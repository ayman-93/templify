import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { DocumentGenerationJobData } from '@shared/lib/queue';
import { ProcessDocumentGenerationUseCase } from '@shared/core/use-cases/process-generation/process-generation.use-case';
import { StorageFactory } from '@shared/infrastructure/storage/storage-factory';
import { DocxProcessorAdapter } from '@shared/infrastructure/file-processors/docx-processor.adapter';
import { PdfProcessorAdapter } from '@shared/infrastructure/file-processors/pdf-processor.adapter';
import { JobRepository } from '@shared/infrastructure/repositories/job.repository';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.worker;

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
  logger.info('Processing job', { jobId: job.id });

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

    logger.info('Job completed successfully', { jobId: job.id });

    return {
      success: true,
      message: 'Documents generated successfully',
    };
  } catch (error) {
    logger.error('Job failed', { jobId: job.id, error: error instanceof Error ? error.message : error });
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
  logger.info('Job completed', { jobId: job.id });
});

documentGenerationWorker.on('failed', (job, err) => {
  logger.error('Job failed', { jobId: job?.id, error: err?.message });
});

documentGenerationWorker.on('error', (err) => {
  logger.error('Worker error', { error: err?.message });
});

documentGenerationWorker.on('stalled', (jobId) => {
  logger.warn('Job stalled', { jobId });
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down gracefully');
  await documentGenerationWorker.close();
  await connection.quit();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down gracefully');
  await documentGenerationWorker.close();
  await connection.quit();
  process.exit(0);
});

logger.info('Document generation worker started');

export default documentGenerationWorker;
