import { IJobQueue } from '@shared/core/interfaces/job-queue.interface';
import { InProcessQueueAdapter, JobProcessor } from './in-process-queue.adapter';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.queue;

/**
 * Queue type options
 */
export type QueueType = 'in-process' | 'bullmq';

/**
 * Queue factory options
 */
export interface QueueFactoryOptions {
  type?: QueueType;
  concurrency?: number;
  processor?: JobProcessor;
}

/**
 * Queue Factory
 * Creates appropriate queue adapter based on environment and configuration
 *
 * For Electron desktop apps: Uses in-process queue (no Redis dependency)
 * For server deployments: Can use BullMQ with Redis (optional)
 */
export class QueueFactory {
  private static instance: IJobQueue | null = null;
  private static queueType: QueueType = 'in-process';

  /**
   * Create or get queue instance
   * Uses singleton pattern for consistent queue across the app
   */
  static createQueue(options?: QueueFactoryOptions): IJobQueue {
    const type = options?.type ?? this.getDefaultQueueType();

    // Return existing instance if same type
    if (this.instance && this.queueType === type) {
      return this.instance;
    }

    // Create new instance
    switch (type) {
      case 'in-process':
        const inProcessQueue = new InProcessQueueAdapter({
          concurrency: options?.concurrency ?? 3,
        });

        // Set processor if provided
        if (options?.processor) {
          inProcessQueue.setProcessor(options.processor);
        }

        this.instance = inProcessQueue;
        this.queueType = type;
        logger.info('Created in-process queue', { concurrency: options?.concurrency ?? 3 });
        break;

      case 'bullmq':
        // BullMQ requires Redis and is optional for server deployments
        // Lazy import to avoid loading BullMQ in Electron
        throw new Error(
          'BullMQ queue is not available in this build. Use in-process queue for desktop apps.'
        );

      default:
        throw new Error(`Unknown queue type: ${type}`);
    }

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
    if (this.instance && this.queueType === 'in-process') {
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
   * Get default queue type based on environment
   */
  private static getDefaultQueueType(): QueueType {
    // Check environment variable
    const envType = process.env.QUEUE_TYPE as QueueType | undefined;
    if (envType && ['in-process', 'bullmq'].includes(envType)) {
      return envType;
    }

    // Default to in-process for Electron/desktop
    return 'in-process';
  }

  /**
   * Check if queue is initialized
   */
  static isInitialized(): boolean {
    return this.instance !== null;
  }

  /**
   * Get current queue type
   */
  static getQueueType(): QueueType {
    return this.queueType;
  }
}
