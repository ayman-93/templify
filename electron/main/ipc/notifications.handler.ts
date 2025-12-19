/**
 * Notifications IPC Handler
 * Replaces: Stub implementation with full offline-capable notification system
 *
 * Channels:
 * - notifications:send - Send notification (queues if offline)
 * - notifications:queue - List queued notifications
 * - notifications:processQueue - Process pending queue
 * - notifications:getStats - Get queue statistics
 * - notifications:testConnection - Test channel connectivity
 * - notifications:clearQueue - Clear old/failed notifications
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import type { ChannelType, NotificationPayload } from '../../../shared/shared/types';
import { loggers } from '../../../shared/shared/utils/logger';

const logger = loggers.notification;

// Types for IPC data
interface SendNotificationData {
  channelType: ChannelType;
  recipient: string;
  subject?: string;
  body: string;
  attachments?: string[];
}

interface ClearQueueOptions {
  olderThanDays?: number;
  failedOnly?: boolean;
}

/**
 * Register notification IPC handlers
 */
export function registerNotificationHandlers(): void {
  logger.info('Registering notification handlers...');

  /**
   * notifications:send - Send notification (queues if offline)
   */
  ipcMain.handle('notifications:send', async (_event, data: SendNotificationData) => {
    try {
      if (!data.recipient) {
        return ipcError(new Error('Recipient is required'));
      }

      if (!data.body) {
        return ipcError(new Error('Message body is required'));
      }

      if (!data.channelType) {
        return ipcError(new Error('Channel type is required'));
      }

      const { getNotificationService } = await import(
        '../../../shared/infrastructure/notifications/notification.service'
      );

      const service = getNotificationService();

      const payload: NotificationPayload = {
        recipient: data.recipient,
        subject: data.subject,
        body: data.body,
        attachments: data.attachments,
      };

      const result = await service.send(data.channelType, payload);

      return ipcSuccess({
        success: result.success,
        messageId: result.messageId,
        error: result.error,
        retryable: result.retryable,
        queued: !result.success && result.retryable,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * notifications:queue - List queued notifications
   */
  ipcMain.handle('notifications:queue', async (_event, options?: { limit?: number }) => {
    try {
      const { getNotificationQueueRepository } = await import(
        '../../../shared/infrastructure/repositories/notification-queue.repository'
      );

      const repository = getNotificationQueueRepository();
      const limit = options?.limit || 50;

      const pending = await repository.findPending(limit);

      return ipcSuccess({
        notifications: pending,
        count: pending.length,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * notifications:processQueue - Process pending notifications
   */
  ipcMain.handle('notifications:processQueue', async (_event, options?: { limit?: number }) => {
    try {
      const { getNotificationService } = await import(
        '../../../shared/infrastructure/notifications/notification.service'
      );

      const service = getNotificationService();
      const result = await service.processQueue(options?.limit || 10);

      return ipcSuccess(result);
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * notifications:getStats - Get queue statistics
   */
  ipcMain.handle('notifications:getStats', async () => {
    try {
      const { getNotificationService } = await import(
        '../../../shared/infrastructure/notifications/notification.service'
      );

      const service = getNotificationService();
      const stats = await service.getStats();

      return ipcSuccess(stats);
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * notifications:testConnection - Test channel connectivity
   */
  ipcMain.handle('notifications:testConnection', async (_event, channelType: ChannelType) => {
    try {
      if (!channelType) {
        return ipcError(new Error('Channel type is required'));
      }

      const { getNotificationService } = await import(
        '../../../shared/infrastructure/notifications/notification.service'
      );

      const service = getNotificationService();
      const connected = await service.testChannel(channelType);

      return ipcSuccess({
        channelType,
        connected,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * notifications:clearQueue - Clear old/failed notifications
   */
  ipcMain.handle('notifications:clearQueue', async (_event, options: ClearQueueOptions = {}) => {
    try {
      const { getNotificationService } = await import(
        '../../../shared/infrastructure/notifications/notification.service'
      );

      const service = getNotificationService();
      const deleted = await service.clearQueue(options);

      return ipcSuccess({
        deleted,
        olderThanDays: options.olderThanDays,
        failedOnly: options.failedOnly,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * notifications:getAvailableChannels - Get configured channels
   */
  ipcMain.handle('notifications:getAvailableChannels', async () => {
    try {
      const { NotificationChannelFactory } = await import(
        '../../../shared/infrastructure/notifications/notification-channel.factory'
      );

      const available = NotificationChannelFactory.getAvailableChannels();

      return ipcSuccess({
        channels: available,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Notification handlers registered');
}
