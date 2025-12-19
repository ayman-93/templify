/**
 * Notification Service
 * Orchestrates notification delivery with offline queueing support
 */
import type {
  INotificationService,
  INotificationQueueRepository,
  IConnectivityChecker,
} from '@shared/core/interfaces/notification.interface';
import type {
  ChannelType,
  NotificationPayload,
  NotificationResult,
  QueuedNotification,
  ProcessQueueResult,
  NotificationQueueStats,
} from '@shared/shared/types';
import { getConfig } from '@shared/shared/config';
import { NotificationChannelFactory } from './notification-channel.factory';
import { getNotificationQueueRepository } from '@shared/infrastructure/repositories/notification-queue.repository';
import { getConnectivityChecker } from '@shared/infrastructure/network/connectivity-checker';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.notification;

/**
 * Notification Service Options
 */
export interface NotificationServiceOptions {
  /** Custom repository (for testing) */
  repository?: INotificationQueueRepository;
  /** Custom connectivity checker (for testing) */
  connectivityChecker?: IConnectivityChecker;
  /** Auto-start connectivity monitoring */
  autoStartMonitoring?: boolean;
}

/**
 * Notification Service Implementation
 * Manages notification delivery with offline queueing
 */
export class NotificationService implements INotificationService {
  private repository: INotificationQueueRepository;
  private connectivityChecker: IConnectivityChecker;
  private isProcessing: boolean = false;

  constructor(options: NotificationServiceOptions = {}) {
    this.repository = options.repository || getNotificationQueueRepository();
    this.connectivityChecker = options.connectivityChecker || getConnectivityChecker();

    // Set up connectivity event handlers
    this.connectivityChecker.on('online', () => this.onOnline());
    this.connectivityChecker.on('offline', () => this.onOffline());

    // Start monitoring if requested
    if (options.autoStartMonitoring) {
      this.connectivityChecker.startMonitoring();
    }
  }

  /**
   * Send a notification (queues if offline or channel requires internet)
   */
  async send(
    channelType: ChannelType,
    payload: NotificationPayload
  ): Promise<NotificationResult> {
    logger.debug('Sending notification', { channelType, recipient: payload.recipient });

    // Get the channel adapter
    const channel = NotificationChannelFactory.create(channelType);

    // Check if channel is configured
    if (!channel.isConfigured()) {
      logger.warn('Channel not configured', { channelType });
      return {
        success: false,
        error: `${channelType} channel is not configured`,
        retryable: false,
      };
    }

    // Check connectivity for internet-dependent channels
    if (channel.requiresInternet) {
      const isOnline = await this.connectivityChecker.isOnline();
      if (!isOnline) {
        logger.info('Offline - queueing notification', { channelType });
        const queued = await this.queue(channelType, payload);
        return {
          success: false,
          error: 'Notification queued for delivery when online',
          messageId: queued.id,
          retryable: true,
        };
      }
    }

    // Try to send the notification
    const result = await channel.send(payload);

    // Queue for retry if failed and retryable
    if (!result.success && result.retryable) {
      logger.info('Send failed - queueing for retry', { channelType, error: result.error });
      await this.queue(channelType, payload);
    }

    return result;
  }

  /**
   * Queue a notification for later delivery
   */
  async queue(
    channelType: ChannelType,
    payload: NotificationPayload
  ): Promise<QueuedNotification> {
    const config = getConfig();
    const retryPolicy = config.notifications?.retryPolicy || {
      maxRetries: 3,
      backoffMs: 5000,
      backoffMultiplier: 2,
    };

    const queued = await this.repository.save({
      channelType,
      recipient: payload.recipient,
      subject: payload.subject,
      body: payload.body,
      attachments: payload.attachments,
      status: 'PENDING',
      retryCount: 0,
      maxRetries: retryPolicy.maxRetries,
      lastError: undefined,
      processedAt: undefined,
      nextRetryAt: undefined,
    });

    logger.info('Notification queued', { id: queued.id, channelType });
    return queued;
  }

  /**
   * Process pending notifications in the queue
   */
  async processQueue(limit: number = 10): Promise<ProcessQueueResult> {
    if (this.isProcessing) {
      logger.debug('Queue processing already in progress');
      return { processed: 0, succeeded: 0, failed: 0, remaining: 0 };
    }

    this.isProcessing = true;
    const result: ProcessQueueResult = {
      processed: 0,
      succeeded: 0,
      failed: 0,
      remaining: 0,
    };

    try {
      // Check connectivity first
      const isOnline = await this.connectivityChecker.isOnline();
      if (!isOnline) {
        logger.debug('Offline - skipping queue processing');
        const stats = await this.repository.getStats();
        result.remaining = stats.pending + stats.failed;
        return result;
      }

      // Get pending notifications
      const pending = await this.repository.findPending(limit);

      // Also get notifications ready for retry
      const retryable = await this.repository.findReadyForRetry(limit - pending.length);

      const toProcess = [...pending, ...retryable].slice(0, limit);

      for (const notification of toProcess) {
        result.processed++;

        try {
          // Mark as processing
          await this.repository.markAsProcessing(notification.id);

          // Get channel and send
          const channel = NotificationChannelFactory.create(notification.channelType);
          const sendResult = await channel.send({
            id: notification.id,
            recipient: notification.recipient,
            subject: notification.subject,
            body: notification.body,
            attachments: notification.attachments,
          });

          if (sendResult.success) {
            await this.repository.markAsSent(notification.id, sendResult.messageId);
            result.succeeded++;
          } else {
            // Calculate next retry time with exponential backoff
            const config = getConfig();
            const retryPolicy = config.notifications?.retryPolicy || {
              maxRetries: 3,
              backoffMs: 5000,
              backoffMultiplier: 2,
            };

            const newRetryCount = notification.retryCount + 1;
            const backoffMs = retryPolicy.backoffMs * Math.pow(retryPolicy.backoffMultiplier, newRetryCount - 1);
            const nextRetryAt = new Date(Date.now() + backoffMs);

            await this.repository.incrementRetryCount(notification.id);
            await this.repository.markAsFailed(
              notification.id,
              sendResult.error || 'Unknown error',
              newRetryCount < notification.maxRetries ? nextRetryAt : undefined
            );
            result.failed++;
          }
        } catch (error) {
          logger.error('Error processing notification', { id: notification.id, error });
          await this.repository.markAsFailed(
            notification.id,
            error instanceof Error ? error.message : 'Unknown error'
          );
          result.failed++;
        }
      }

      // Get remaining count
      const stats = await this.repository.getStats();
      result.remaining = stats.pending;

      logger.info('Queue processing complete', { ...result });
    } finally {
      this.isProcessing = false;
    }

    return result;
  }

  /**
   * Get count of pending notifications
   */
  async getPendingCount(): Promise<number> {
    const stats = await this.repository.getStats();
    return stats.pending;
  }

  /**
   * Get queue statistics
   */
  async getStats(): Promise<NotificationQueueStats> {
    return this.repository.getStats();
  }

  /**
   * Test connectivity for a specific channel
   */
  async testChannel(channelType: ChannelType): Promise<boolean> {
    const channel = NotificationChannelFactory.create(channelType);

    if (!channel.isConfigured()) {
      return false;
    }

    return channel.testConnection();
  }

  /**
   * Clear old or failed notifications
   */
  async clearQueue(options: {
    olderThanDays?: number;
    failedOnly?: boolean;
  }): Promise<number> {
    if (options.failedOnly) {
      return this.repository.clearFailed();
    }

    if (options.olderThanDays) {
      return this.repository.deleteOld(options.olderThanDays);
    }

    return 0;
  }

  /**
   * Handle coming online - process queued notifications
   */
  private async onOnline(): Promise<void> {
    logger.info('Online - processing notification queue');
    try {
      await this.processQueue();
    } catch (error) {
      logger.error('Failed to process queue on online event', { error });
    }
  }

  /**
   * Handle going offline
   */
  private onOffline(): void {
    logger.info('Offline - notifications will be queued');
  }
}

/**
 * Singleton instance
 */
let notificationServiceInstance: NotificationService | null = null;

/**
 * Get the notification service instance (singleton)
 */
export function getNotificationService(options?: NotificationServiceOptions): NotificationService {
  if (!notificationServiceInstance) {
    notificationServiceInstance = new NotificationService(options);
  }
  return notificationServiceInstance;
}

/**
 * Reset the notification service instance (for testing)
 */
export function resetNotificationService(): void {
  notificationServiceInstance = null;
}
