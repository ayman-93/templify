import PQueue from 'p-queue';
import { EventEmitter } from 'events';
import {
  IJobQueue,
  JobQueueOptions,
  JobQueueStatus,
  QueueStats,
} from '@shared/core/interfaces/job-queue.interface';
import { GenerationJobData, JobReturnValue } from '@shared/types';
import { QueueError } from '@shared/errors/app-error';
import { loggers } from '@shared/utils/logger';

const logger = loggers.queue;

/**
 * In-process job structure
 */
interface InProcessJob {
  id: string;
  data: GenerationJobData;
  state: 'waiting' | 'active' | 'completed' | 'failed' | 'delayed';
  progress: number;
  returnValue?: JobReturnValue;
  failedReason?: string;
  processedOn?: number;
  finishedOn?: number;
  createdAt: number;
  options?: JobQueueOptions;
  attempts: number;
  maxAttempts: number;
}

/**
 * Job processor function type
 */
export type JobProcessor = (
  job: InProcessJob,
  updateProgress: (progress: number) => Promise<void>
) => Promise<JobReturnValue>;

/**
 * In-Process Queue Adapter
 * Uses p-queue for concurrency control with in-memory job storage
 * Suitable for Electron desktop apps without Redis dependency
 */
export class InProcessQueueAdapter implements IJobQueue {
  private queue: PQueue;
  private jobs: Map<string, InProcessJob>;
  private events: EventEmitter;
  private processor: JobProcessor | null = null;
  private isPaused: boolean = false;

  // Job-level control sets
  private cancelledJobs: Set<string> = new Set();
  private pausedJobs: Set<string> = new Set();

  constructor(options?: { concurrency?: number }) {
    this.queue = new PQueue({
      concurrency: options?.concurrency ?? 3,
    });
    this.jobs = new Map();
    this.events = new EventEmitter();
  }

  /**
   * Set the job processor function
   */
  setProcessor(processor: JobProcessor): void {
    this.processor = processor;
  }

  /**
   * Get EventEmitter for subscribing to events
   */
  getEvents(): EventEmitter {
    return this.events;
  }

  async add(
    jobData: GenerationJobData,
    options?: JobQueueOptions
  ): Promise<string> {
    try {
      const jobId = jobData.jobId;

      // Create job record
      const job: InProcessJob = {
        id: jobId,
        data: jobData,
        state: options?.delay ? 'delayed' : 'waiting',
        progress: 0,
        createdAt: Date.now(),
        options,
        attempts: 0,
        maxAttempts: options?.attempts ?? 3,
      };

      this.jobs.set(jobId, job);
      this.events.emit('job:added', job);

      // Handle delayed jobs
      if (options?.delay && options.delay > 0) {
        setTimeout(() => {
          const delayedJob = this.jobs.get(jobId);
          if (delayedJob && delayedJob.state === 'delayed') {
            delayedJob.state = 'waiting';
            this.enqueueJob(jobId);
          }
        }, options.delay);
      } else {
        // Enqueue immediately
        this.enqueueJob(jobId);
      }

      return jobId;
    } catch (error) {
      throw new QueueError(
        'Failed to add job to queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Enqueue job for processing
   */
  private enqueueJob(jobId: string): void {
    if (this.isPaused) return;

    this.queue.add(async () => {
      await this.processJob(jobId);
    });
  }

  /**
   * Process a single job
   */
  private async processJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job || job.state === 'completed' || job.state === 'failed') {
      return;
    }

    // Check if job was cancelled before starting
    if (this.isJobCancelled(jobId)) {
      logger.info('Job was cancelled before processing started', { jobId });
      this.clearCancelledJob(jobId);
      return;
    }

    if (!this.processor) {
      logger.warn('No processor set, skipping job', { jobId });
      return;
    }

    // Mark as active
    job.state = 'active';
    job.processedOn = Date.now();
    job.attempts++;
    this.events.emit('job:active', job);

    try {
      // Create progress updater with cancellation/pause checks
      const updateProgress = async (progress: number): Promise<void> => {
        // Check for cancellation
        if (this.isJobCancelled(jobId)) {
          logger.info('Job cancelled during processing', { jobId, progress });
          this.clearCancelledJob(jobId);
          throw new Error('Job was cancelled');
        }

        // Wait while paused
        while (this.isJobPaused(jobId)) {
          await new Promise(resolve => setTimeout(resolve, 500));
          // Check for cancellation while paused
          if (this.isJobCancelled(jobId)) {
            logger.info('Job cancelled while paused', { jobId });
            this.clearCancelledJob(jobId);
            throw new Error('Job was cancelled');
          }
        }

        job.progress = progress;
        this.events.emit('job:progress', { jobId, progress });
      };

      // Execute processor
      const result = await this.processor(job, updateProgress);

      // Mark as completed
      job.state = 'completed';
      job.returnValue = result;
      job.finishedOn = Date.now();
      job.progress = 100;
      this.events.emit('job:completed', job);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      // Don't retry cancelled jobs
      if (errorMessage === 'Job was cancelled') {
        logger.info('Job cancelled, not retrying', { jobId });
        job.state = 'failed';
        job.failedReason = 'Cancelled';
        job.finishedOn = Date.now();
        this.events.emit('job:cancelled', { job });
        return;
      }

      // Check if we should retry
      if (job.attempts < job.maxAttempts) {
        const backoff = job.options?.backoff;
        const delay = backoff
          ? backoff.type === 'exponential'
            ? backoff.delay * Math.pow(2, job.attempts - 1)
            : backoff.delay
          : 2000 * job.attempts; // Default exponential backoff

        logger.info('Job failed, scheduling retry', {
          jobId,
          attempt: job.attempts,
          maxAttempts: job.maxAttempts,
          retryDelayMs: delay,
        });

        job.state = 'delayed';
        setTimeout(() => {
          const retryJob = this.jobs.get(jobId);
          if (retryJob && retryJob.state === 'delayed') {
            retryJob.state = 'waiting';
            this.enqueueJob(jobId);
          }
        }, delay);

        this.events.emit('job:retry', { job, error: errorMessage, delay });
      } else {
        // Max attempts reached, mark as failed
        job.state = 'failed';
        job.failedReason = errorMessage;
        job.finishedOn = Date.now();
        this.events.emit('job:failed', { job, error: errorMessage });
      }
    }
  }

  async getStatus(jobId: string): Promise<JobQueueStatus | null> {
    try {
      const job = this.jobs.get(jobId);
      if (!job) {
        return null;
      }

      return {
        id: job.id,
        state: job.state,
        progress: job.progress,
        data: job.data,
        returnValue: job.returnValue,
        failedReason: job.failedReason,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
      };
    } catch (error) {
      throw new QueueError(
        'Failed to get job status',
        error instanceof Error ? error : undefined
      );
    }
  }

  async updateProgress(jobId: string, progress: number): Promise<void> {
    try {
      const job = this.jobs.get(jobId);
      if (job) {
        job.progress = progress;
        this.events.emit('job:progress', { jobId, progress });
      }
    } catch (error) {
      throw new QueueError(
        'Failed to update job progress',
        error instanceof Error ? error : undefined
      );
    }
  }

  async remove(jobId: string): Promise<boolean> {
    try {
      const existed = this.jobs.has(jobId);
      this.jobs.delete(jobId);
      if (existed) {
        this.events.emit('job:removed', jobId);
      }
      return existed;
    } catch (error) {
      throw new QueueError(
        'Failed to remove job',
        error instanceof Error ? error : undefined
      );
    }
  }

  async pause(): Promise<void> {
    try {
      this.isPaused = true;
      this.queue.pause();
      this.events.emit('queue:paused');
    } catch (error) {
      throw new QueueError(
        'Failed to pause queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  async resume(): Promise<void> {
    try {
      this.isPaused = false;
      this.queue.start();

      // Re-enqueue waiting jobs
      for (const [jobId, job] of this.jobs) {
        if (job.state === 'waiting') {
          this.enqueueJob(jobId);
        }
      }

      this.events.emit('queue:resumed');
    } catch (error) {
      throw new QueueError(
        'Failed to resume queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  async getStats(): Promise<QueueStats> {
    try {
      let waiting = 0;
      let active = 0;
      let completed = 0;
      let failed = 0;
      let delayed = 0;

      for (const job of this.jobs.values()) {
        switch (job.state) {
          case 'waiting':
            waiting++;
            break;
          case 'active':
            active++;
            break;
          case 'completed':
            completed++;
            break;
          case 'failed':
            failed++;
            break;
          case 'delayed':
            delayed++;
            break;
        }
      }

      return {
        waiting,
        active,
        completed,
        failed,
        delayed,
        total: this.jobs.size,
      };
    } catch (error) {
      throw new QueueError(
        'Failed to get queue stats',
        error instanceof Error ? error : undefined
      );
    }
  }

  async clean(olderThanMs: number, limit?: number): Promise<number> {
    try {
      const now = Date.now();
      const cutoff = now - olderThanMs;
      let cleaned = 0;
      const maxClean = limit ?? 100;

      for (const [jobId, job] of this.jobs) {
        if (cleaned >= maxClean) break;

        // Only clean completed or failed jobs
        if (
          (job.state === 'completed' || job.state === 'failed') &&
          (job.finishedOn ?? job.createdAt) < cutoff
        ) {
          this.jobs.delete(jobId);
          cleaned++;
        }
      }

      if (cleaned > 0) {
        this.events.emit('queue:cleaned', cleaned);
      }

      return cleaned;
    } catch (error) {
      throw new QueueError(
        'Failed to clean queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  async close(): Promise<void> {
    try {
      this.queue.pause();
      this.queue.clear();
      this.jobs.clear();
      this.events.removeAllListeners();
      this.events.emit('queue:closed');
    } catch (error) {
      throw new QueueError(
        'Failed to close queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Get pending job count (for external monitoring)
   */
  getPendingCount(): number {
    return this.queue.pending;
  }

  /**
   * Get queue size (for external monitoring)
   */
  getQueueSize(): number {
    return this.queue.size;
  }

  // =========================================================================
  // Job-level cancellation and pause controls
  // =========================================================================

  /**
   * Cancel a specific job
   * Adds job to cancelled set and removes from queue
   * Running jobs will stop at next progress check
   */
  cancelJob(jobId: string): boolean {
    this.cancelledJobs.add(jobId);
    const job = this.jobs.get(jobId);
    if (job) {
      this.remove(jobId);
      logger.info('Job cancelled', { jobId, wasActive: job.state === 'active' });
      return true;
    }
    logger.info('Job cancellation requested (not in queue)', { jobId });
    return false;
  }

  /**
   * Check if a job has been cancelled
   */
  isJobCancelled(jobId: string): boolean {
    return this.cancelledJobs.has(jobId);
  }

  /**
   * Clear cancelled status for a job
   */
  clearCancelledJob(jobId: string): void {
    this.cancelledJobs.delete(jobId);
  }

  /**
   * Pause a specific job
   * Running job will pause at next progress check
   */
  pauseJob(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (job && job.state === 'active') {
      this.pausedJobs.add(jobId);
      logger.info('Job paused', { jobId });
      return true;
    }
    return false;
  }

  /**
   * Resume a paused job
   */
  resumeJob(jobId: string): boolean {
    if (this.pausedJobs.has(jobId)) {
      this.pausedJobs.delete(jobId);
      logger.info('Job resumed', { jobId });
      return true;
    }
    return false;
  }

  /**
   * Check if a job is paused
   */
  isJobPaused(jobId: string): boolean {
    return this.pausedJobs.has(jobId);
  }

  /**
   * Check if job should continue (for pause/cancel checks without updating progress)
   * Throws if cancelled, waits if paused
   */
  async checkShouldContinue(jobId: string): Promise<void> {
    if (this.isJobCancelled(jobId)) {
      this.clearCancelledJob(jobId);
      throw new Error('Job was cancelled');
    }
    while (this.isJobPaused(jobId)) {
      await new Promise(resolve => setTimeout(resolve, 500));
      if (this.isJobCancelled(jobId)) {
        this.clearCancelledJob(jobId);
        throw new Error('Job was cancelled');
      }
    }
  }
}
