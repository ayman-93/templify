/**
 * In-Process Worker for Electron Desktop
 *
 * Sets up the InProcessQueueAdapter with a processor that handles
 * document generation jobs without requiring Redis/BullMQ.
 *
 * Usage: Call initializeInProcessQueue() during app startup
 */
import { QueueFactory } from '@shared/infrastructure/queue/queue-factory';
import { InProcessQueueAdapter, JobProcessor } from '@shared/infrastructure/queue/in-process-queue.adapter';
import { ProcessDocumentGenerationUseCase } from '@shared/core/use-cases/process-generation/process-generation.use-case';
import { StorageFactory } from '@shared/infrastructure/storage/storage-factory';
import { DocxProcessorAdapter } from '@shared/infrastructure/file-processors/docx-processor.adapter';
import { PdfProcessorAdapter, PdfProcessorConfig } from '@shared/infrastructure/file-processors/pdf-processor.adapter';
import { JobRepository } from '@shared/infrastructure/repositories/job.repository';
import { loggers } from '@shared/utils/logger';

const logger = loggers.worker;

// Converter config - will be set during initialization
let converterConfig: PdfProcessorConfig = {};

/**
 * Set the converter configuration for PDF processing
 * Should be called during app initialization with converter detection results
 */
export function setConverterConfig(config: PdfProcessorConfig): void {
  converterConfig = config;
  logger.info('Converter config set', {
    preferredConverter: config.preferredConverter,
    wordPath: config.wordPath ? 'detected' : 'not detected',
  });
}

/**
 * Create the job processor function
 * Processes document generation jobs using ProcessDocumentGenerationUseCase
 */
function createJobProcessor(): JobProcessor {
  return async (job, updateProgress) => {
    logger.info('Processing job', { jobId: job.id, converter: converterConfig.preferredConverter || 'auto' });

    try {
      // Create PDF processor with converter config
      const pdfProcessor = new PdfProcessorAdapter(converterConfig);

      // Create use case with dependencies
      const useCase = new ProcessDocumentGenerationUseCase(
        StorageFactory.create(),
        new DocxProcessorAdapter(),
        pdfProcessor,
        new JobRepository()
      );

      // Execute business logic with progress callback
      await useCase.execute(job.data, {
        onProgress: updateProgress,
      });

      logger.info('Job completed successfully', { jobId: job.id });

      return {
        success: true,
        message: 'Documents generated successfully',
      };
    } catch (error) {
      logger.error('Job failed', {
        jobId: job.id,
        error: error instanceof Error ? error.message : error,
      });
      throw error; // Let the queue handle retry logic
    }
  };
}

/**
 * Initialize the in-process queue with the document generation processor
 * Call this during Electron app startup
 */
export function initializeInProcessQueue(): InProcessQueueAdapter {
  logger.info('Initializing in-process queue...');

  // Create queue with processor
  const queue = QueueFactory.createQueue({
    concurrency: 3,
    processor: createJobProcessor(),
  }) as InProcessQueueAdapter;

  // Set up event logging
  const events = queue.getEvents();

  events.on('job:added', (job) => {
    logger.info('Job added to queue', { jobId: job.id });
  });

  events.on('job:active', (job) => {
    logger.info('Job started processing', { jobId: job.id });
  });

  events.on('job:completed', (job) => {
    logger.info('Job completed', { jobId: job.id });
  });

  events.on('job:failed', async ({ job, error }) => {
    logger.error('Job failed after all retries', { jobId: job.id, error });

    // Mark job as FAILED in database
    try {
      const jobRepository = new JobRepository();
      const jobEntity = await jobRepository.findById(job.id);
      if (jobEntity && !jobEntity.isFinished()) {
        jobEntity.fail(error);
        await jobRepository.save(jobEntity);
        logger.info('Job marked as failed in database', { jobId: job.id });
      }
    } catch (err) {
      logger.error('Failed to update job status in database', {
        jobId: job.id,
        error: err instanceof Error ? err.message : err,
      });
    }
  });

  events.on('job:retry', ({ job, delay }) => {
    logger.warn('Job will retry', { jobId: job.id, attempt: job.attempts, delay });
  });

  events.on('job:progress', ({ jobId, progress }) => {
    logger.debug('Job progress', { jobId, progress });
  });

  logger.info('In-process queue initialized successfully');

  return queue;
}

/**
 * Get the current queue instance
 */
export function getInProcessQueue(): InProcessQueueAdapter | null {
  return QueueFactory.getInProcessQueue();
}

/**
 * Shutdown the in-process queue gracefully
 */
export async function shutdownInProcessQueue(): Promise<void> {
  logger.info('Shutting down in-process queue...');
  await QueueFactory.closeQueue();
  logger.info('In-process queue shutdown complete');
}
