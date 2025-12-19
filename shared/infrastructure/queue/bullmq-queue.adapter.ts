import { IJobQueue, JobQueueOptions, JobQueueStatus, QueueStats } from '@shared/core/interfaces/job-queue.interface';
import { GenerationJobData } from '@shared/shared/types';
import { QueueError } from '@shared/shared/errors/app-error';
import { documentQueue } from '@shared/lib/queue';

/**
 * BullMQ Queue Adapter
 * Wraps existing BullMQ implementation to implement interface
 */
export class BullMQQueueAdapter implements IJobQueue {
  async add(
    jobData: GenerationJobData,
    options?: JobQueueOptions
  ): Promise<string> {
    try {
      const job = await documentQueue.add('generate-documents', jobData, {
        jobId: jobData.jobId,
        priority: options?.priority,
        delay: options?.delay,
        attempts: options?.attempts,
        backoff: options?.backoff,
      });

      return job.id as string;
    } catch (error) {
      throw new QueueError(
        'Failed to add job to queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  async getStatus(jobId: string): Promise<JobQueueStatus | null> {
    try {
      const job = await documentQueue.getJob(jobId);

      if (!job) {
        return null;
      }

      const state = await job.getState();

      return {
        id: job.id as string,
        state: state as 'waiting' | 'active' | 'completed' | 'failed' | 'delayed',
        progress: (job.progress as number) || 0,
        data: job.data as GenerationJobData,
        returnValue: job.returnvalue,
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
      const job = await documentQueue.getJob(jobId);
      if (job) {
        await job.updateProgress(progress);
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
      const job = await documentQueue.getJob(jobId);
      if (job) {
        await job.remove();
        return true;
      }
      return false;
    } catch (error) {
      throw new QueueError(
        'Failed to remove job',
        error instanceof Error ? error : undefined
      );
    }
  }

  async pause(): Promise<void> {
    try {
      await documentQueue.pause();
    } catch (error) {
      throw new QueueError(
        'Failed to pause queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  async resume(): Promise<void> {
    try {
      await documentQueue.resume();
    } catch (error) {
      throw new QueueError(
        'Failed to resume queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  async getStats(): Promise<QueueStats> {
    try {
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
    } catch (error) {
      throw new QueueError(
        'Failed to get queue stats',
        error instanceof Error ? error : undefined
      );
    }
  }

  async clean(olderThanMs: number, limit?: number): Promise<number> {
    try {
      const result = await documentQueue.clean(
        olderThanMs,
        limit || 100,
        'completed'
      );
      return result.length;
    } catch (error) {
      throw new QueueError(
        'Failed to clean queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  async close(): Promise<void> {
    try {
      await documentQueue.close();
    } catch (error) {
      throw new QueueError(
        'Failed to close queue',
        error instanceof Error ? error : undefined
      );
    }
  }
}
