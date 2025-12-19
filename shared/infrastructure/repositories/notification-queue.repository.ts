/**
 * Notification Queue Repository
 * Manages persistence of queued notifications for offline delivery
 */
import { PrismaClient } from '@prisma/client';
import type { INotificationQueueRepository } from '@shared/core/interfaces/notification.interface';
import type {
  QueuedNotification,
  NotificationStatus,
  ChannelType,
  NotificationQueueStats,
} from '@shared/shared/types';
import { DatabaseError } from '@shared/shared/errors/app-error';
import { serializeArray, parseArray } from '@shared/shared/utils/sqlite-json';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.notification;

// Get Prisma client
let prisma: PrismaClient;

function getPrisma(): PrismaClient {
  if (!prisma) {
    prisma = new PrismaClient();
  }
  return prisma;
}

/**
 * Notification Queue Repository Implementation
 */
export class NotificationQueueRepository implements INotificationQueueRepository {
  /**
   * Save a new notification to the queue
   */
  async save(
    notification: Omit<QueuedNotification, 'id' | 'createdAt'>
  ): Promise<QueuedNotification> {
    try {
      const db = getPrisma();

      const created = await db.notificationQueue.create({
        data: {
          channelType: notification.channelType,
          recipient: notification.recipient,
          subject: notification.subject,
          body: notification.body,
          attachments: serializeArray(notification.attachments || []),
          status: notification.status,
          retryCount: notification.retryCount,
          maxRetries: notification.maxRetries,
          lastError: notification.lastError,
          processedAt: notification.processedAt,
          nextRetryAt: notification.nextRetryAt,
        },
      });

      logger.debug('Saved notification to queue', { id: created.id });
      return this.toDomain(created);
    } catch (error) {
      logger.error('Failed to save notification to queue', { error });
      throw new DatabaseError(
        'Failed to save notification to queue',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Find a notification by ID
   */
  async findById(id: string): Promise<QueuedNotification | null> {
    try {
      const db = getPrisma();

      const notification = await db.notificationQueue.findUnique({
        where: { id },
      });

      return notification ? this.toDomain(notification) : null;
    } catch (error) {
      logger.error('Failed to find notification', { id, error });
      throw new DatabaseError(
        'Failed to find notification',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Find pending notifications
   */
  async findPending(limit: number = 10): Promise<QueuedNotification[]> {
    try {
      const db = getPrisma();

      const notifications = await db.notificationQueue.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
        take: limit,
      });

      return notifications.map((n) => this.toDomain(n));
    } catch (error) {
      logger.error('Failed to find pending notifications', { error });
      throw new DatabaseError(
        'Failed to find pending notifications',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Find notifications ready for retry
   */
  async findReadyForRetry(limit: number = 10): Promise<QueuedNotification[]> {
    try {
      const db = getPrisma();
      const now = new Date();

      const notifications = await db.notificationQueue.findMany({
        where: {
          status: 'FAILED',
          nextRetryAt: { lte: now },
          retryCount: { lt: getPrisma().notificationQueue.fields.maxRetries },
        },
        orderBy: { nextRetryAt: 'asc' },
        take: limit,
      });

      return notifications.map((n) => this.toDomain(n));
    } catch (_error) {
      // Fallback query without the complex comparison (Prisma may not support field references)
      try {
        const db = getPrisma();
        const now = new Date();

        const notifications = await db.notificationQueue.findMany({
          where: {
            status: 'FAILED',
            nextRetryAt: { lte: now },
          },
          orderBy: { nextRetryAt: 'asc' },
          take: limit * 2, // Get more to filter
        });

        // Filter in memory for retry count
        const filtered = notifications
          .filter((n) => n.retryCount < n.maxRetries)
          .slice(0, limit);

        return filtered.map((n) => this.toDomain(n));
      } catch (innerError) {
        logger.error('Failed to find notifications for retry', { error: innerError });
        throw new DatabaseError(
          'Failed to find notifications for retry',
          innerError instanceof Error ? innerError : undefined
        );
      }
    }
  }

  /**
   * Mark a notification as processing
   */
  async markAsProcessing(id: string): Promise<void> {
    try {
      const db = getPrisma();

      await db.notificationQueue.update({
        where: { id },
        data: { status: 'PROCESSING' },
      });

      logger.debug('Marked notification as processing', { id });
    } catch (error) {
      logger.error('Failed to mark notification as processing', { id, error });
      throw new DatabaseError(
        'Failed to mark notification as processing',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Mark a notification as sent
   */
  async markAsSent(id: string, messageId?: string): Promise<void> {
    try {
      const db = getPrisma();

      await db.notificationQueue.update({
        where: { id },
        data: {
          status: 'SENT',
          processedAt: new Date(),
          lastError: messageId ? `messageId: ${messageId}` : null,
        },
      });

      logger.debug('Marked notification as sent', { id, messageId });
    } catch (error) {
      logger.error('Failed to mark notification as sent', { id, error });
      throw new DatabaseError(
        'Failed to mark notification as sent',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Mark a notification as failed and schedule retry
   */
  async markAsFailed(id: string, errorMessage: string, nextRetryAt?: Date): Promise<void> {
    try {
      const db = getPrisma();

      await db.notificationQueue.update({
        where: { id },
        data: {
          status: 'FAILED',
          lastError: errorMessage,
          nextRetryAt: nextRetryAt,
        },
      });

      logger.debug('Marked notification as failed', { id, nextRetryAt });
    } catch (error) {
      logger.error('Failed to mark notification as failed', { id, error });
      throw new DatabaseError(
        'Failed to mark notification as failed',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Increment retry count
   */
  async incrementRetryCount(id: string): Promise<void> {
    try {
      const db = getPrisma();

      await db.notificationQueue.update({
        where: { id },
        data: {
          retryCount: { increment: 1 },
        },
      });

      logger.debug('Incremented retry count', { id });
    } catch (error) {
      logger.error('Failed to increment retry count', { id, error });
      throw new DatabaseError(
        'Failed to increment retry count',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Delete old notifications
   */
  async deleteOld(olderThanDays: number): Promise<number> {
    try {
      const db = getPrisma();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      const result = await db.notificationQueue.deleteMany({
        where: {
          createdAt: { lt: cutoffDate },
          status: { in: ['SENT', 'FAILED'] },
        },
      });

      logger.info('Deleted old notifications', { count: result.count, olderThanDays });
      return result.count;
    } catch (error) {
      logger.error('Failed to delete old notifications', { error });
      throw new DatabaseError(
        'Failed to delete old notifications',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Get queue statistics
   */
  async getStats(): Promise<NotificationQueueStats> {
    try {
      const db = getPrisma();

      const [pending, processing, sent, failed, total] = await Promise.all([
        db.notificationQueue.count({ where: { status: 'PENDING' } }),
        db.notificationQueue.count({ where: { status: 'PROCESSING' } }),
        db.notificationQueue.count({ where: { status: 'SENT' } }),
        db.notificationQueue.count({ where: { status: 'FAILED' } }),
        db.notificationQueue.count(),
      ]);

      return { pending, processing, sent, failed, total };
    } catch (error) {
      logger.error('Failed to get queue stats', { error });
      throw new DatabaseError(
        'Failed to get queue stats',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Clear all failed notifications
   */
  async clearFailed(): Promise<number> {
    try {
      const db = getPrisma();

      const result = await db.notificationQueue.deleteMany({
        where: { status: 'FAILED' },
      });

      logger.info('Cleared failed notifications', { count: result.count });
      return result.count;
    } catch (error) {
      logger.error('Failed to clear failed notifications', { error });
      throw new DatabaseError(
        'Failed to clear failed notifications',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Convert database record to domain entity
   */
  private toDomain(record: {
    id: string;
    channelType: string;
    recipient: string;
    subject: string | null;
    body: string;
    attachments: string;
    status: string;
    retryCount: number;
    maxRetries: number;
    lastError: string | null;
    createdAt: Date;
    processedAt: Date | null;
    nextRetryAt: Date | null;
  }): QueuedNotification {
    return {
      id: record.id,
      channelType: record.channelType as ChannelType,
      recipient: record.recipient,
      subject: record.subject || undefined,
      body: record.body,
      attachments: parseArray(record.attachments),
      status: record.status as NotificationStatus,
      retryCount: record.retryCount,
      maxRetries: record.maxRetries,
      lastError: record.lastError || undefined,
      createdAt: record.createdAt,
      processedAt: record.processedAt || undefined,
      nextRetryAt: record.nextRetryAt || undefined,
    };
  }
}

/**
 * Singleton instance
 */
let repositoryInstance: NotificationQueueRepository | null = null;

/**
 * Get the notification queue repository instance (singleton)
 */
export function getNotificationQueueRepository(): NotificationQueueRepository {
  if (!repositoryInstance) {
    repositoryInstance = new NotificationQueueRepository();
  }
  return repositoryInstance;
}
