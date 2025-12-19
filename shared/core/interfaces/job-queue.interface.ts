import { GenerationJobData, JobReturnValue } from '@shared/shared/types';

/**
 * Job Queue Interface
 * Defines contract for job queue operations (BullMQ, etc.)
 */
export interface IJobQueue {
  /**
   * Add a job to the queue
   */
  add(jobData: GenerationJobData, options?: JobQueueOptions): Promise<string>;

  /**
   * Get job status and progress
   */
  getStatus(jobId: string): Promise<JobQueueStatus | null>;

  /**
   * Update job progress
   */
  updateProgress(jobId: string, progress: number): Promise<void>;

  /**
   * Remove a job from the queue
   */
  remove(jobId: string): Promise<boolean>;

  /**
   * Pause the queue
   */
  pause(): Promise<void>;

  /**
   * Resume the queue
   */
  resume(): Promise<void>;

  /**
   * Get queue statistics
   */
  getStats(): Promise<QueueStats>;

  /**
   * Clean old jobs
   */
  clean(olderThanMs: number, limit?: number): Promise<number>;

  /**
   * Close queue connections
   */
  close(): Promise<void>;
}

export interface JobQueueOptions {
  priority?: number;
  delay?: number;
  attempts?: number;
  backoff?: {
    type: 'fixed' | 'exponential';
    delay: number;
  };
}

export interface JobQueueStatus {
  id: string;
  state: 'waiting' | 'active' | 'completed' | 'failed' | 'delayed';
  progress: number;
  data: GenerationJobData;
  returnValue?: JobReturnValue;
  failedReason?: string;
  processedOn?: number;
  finishedOn?: number;
}

export interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  total: number;
}
