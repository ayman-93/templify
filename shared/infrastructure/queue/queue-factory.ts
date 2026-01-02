import { IJobQueue } from '@shared/core/interfaces/job-queue.interface';
import { InProcessQueueAdapter, JobProcessor } from './in-process-queue.adapter';
import { loggers } from '@shared/utils/logger';

const logger = loggers.queue;

/**
 * Queue factory options
 */
export interface QueueFactoryOptions {
  concurrency?: number;
  processor?: JobProcessor;
}

/**
 * Queue Factory
 * Creates in-process queue adapter for Electron desktop apps
 * No external dependencies (Redis, etc.)
 */
export class QueueFactory {
  private static instance: IJobQueue | null = null;

  /**
   * Create or get queue instance
   * Uses singleton pattern for consistent queue across the app
   */
  static createQueue(options?: QueueFactoryOptions): IJobQueue {
    // Return existing instance if exists
    if (this.instance) {
      return this.instance;
    }

    const inProcessQueue = new InProcessQueueAdapter({
      concurrency: options?.concurrency ?? 3,
    });

    // Set processor if provided
    if (options?.processor) {
      inProcessQueue.setProcessor(options.processor);
    }

    this.instance = inProcessQueue;
    logger.info('Created in-process queue', { concurrency: options?.concurrency ?? 3 });

    return this.instance;
  }

  /**
   * Get the current queue instance
   */
  static getQueue(): IJobQueue | null {
    return this.instance;
  }

  /**
   * Get queue as InProcessQueueAdapter (for setting processor)
   */
  static getInProcessQueue(): InProcessQueueAdapter | null {
    if (this.instance) {
      return this.instance as InProcessQueueAdapter;
    }
    return null;
  }

  /**
   * Close and reset the queue
   */
  static async closeQueue(): Promise<void> {
    if (this.instance) {
      await this.instance.close();
      this.instance = null;
    }
  }

  /**
   * Check if queue is initialized
   */
  static isInitialized(): boolean {
    return this.instance !== null;
  }
}
