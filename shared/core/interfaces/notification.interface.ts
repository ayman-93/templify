/**
 * Notification Channel Interface
 * Defines contract for notification delivery channels (Email, SMS, WhatsApp)
 */
import type {
  ChannelType,
  NotificationPayload,
  NotificationResult,
  QueuedNotification,
  ProcessQueueResult,
  NotificationQueueStats,
} from '@shared/shared/types';

/**
 * Base interface for notification channels
 */
export interface INotificationChannel {
  /** Channel type identifier */
  readonly type: ChannelType;

  /** Whether this channel requires internet connectivity */
  readonly requiresInternet: boolean;

  /**
   * Send a notification through this channel
   * @param payload - Notification data to send
   * @returns Result indicating success/failure and retry eligibility
   */
  send(payload: NotificationPayload): Promise<NotificationResult>;

  /**
   * Test connectivity to the notification service
   * @returns true if connection is successful
   */
  testConnection(): Promise<boolean>;

  /**
   * Check if this channel is configured and available
   * @returns true if the channel can be used
   */
  isConfigured(): boolean;
}

/**
 * Notification queue repository interface
 */
export interface INotificationQueueRepository {
  /**
   * Save a notification to the queue
   */
  save(notification: Omit<QueuedNotification, 'id' | 'createdAt'>): Promise<QueuedNotification>;

  /**
   * Find a notification by ID
   */
  findById(id: string): Promise<QueuedNotification | null>;

  /**
   * Find pending notifications ready for processing
   * @param limit - Maximum number of notifications to retrieve
   */
  findPending(limit?: number): Promise<QueuedNotification[]>;

  /**
   * Find notifications ready for retry (nextRetryAt <= now)
   */
  findReadyForRetry(limit?: number): Promise<QueuedNotification[]>;

  /**
   * Mark a notification as processing
   */
  markAsProcessing(id: string): Promise<void>;

  /**
   * Mark a notification as sent
   */
  markAsSent(id: string, messageId?: string): Promise<void>;

  /**
   * Mark a notification as failed and schedule retry
   */
  markAsFailed(id: string, error: string, nextRetryAt?: Date): Promise<void>;

  /**
   * Increment retry count for a notification
   */
  incrementRetryCount(id: string): Promise<void>;

  /**
   * Delete old notifications
   * @param olderThanDays - Delete notifications older than this many days
   * @returns Number of deleted notifications
   */
  deleteOld(olderThanDays: number): Promise<number>;

  /**
   * Get queue statistics
   */
  getStats(): Promise<NotificationQueueStats>;

  /**
   * Delete all failed notifications
   */
  clearFailed(): Promise<number>;
}

/**
 * Notification service interface
 * Orchestrates notification delivery with offline support
 */
export interface INotificationService {
  /**
   * Send a notification (queues if offline)
   * @param channelType - The channel to use (EMAIL, SMS, WHATSAPP)
   * @param payload - Notification data
   * @returns Result of the send operation
   */
  send(
    channelType: ChannelType,
    payload: NotificationPayload
  ): Promise<NotificationResult>;

  /**
   * Queue a notification for later delivery
   * @param channelType - The channel to use
   * @param payload - Notification data
   * @returns The queued notification
   */
  queue(
    channelType: ChannelType,
    payload: NotificationPayload
  ): Promise<QueuedNotification>;

  /**
   * Process pending notifications in the queue
   * @param limit - Maximum number to process
   * @returns Processing results
   */
  processQueue(limit?: number): Promise<ProcessQueueResult>;

  /**
   * Get count of pending notifications
   */
  getPendingCount(): Promise<number>;

  /**
   * Get queue statistics
   */
  getStats(): Promise<NotificationQueueStats>;

  /**
   * Test connectivity for a specific channel
   */
  testChannel(channelType: ChannelType): Promise<boolean>;

  /**
   * Clear old or failed notifications
   * @param options - Clear options
   */
  clearQueue(options: {
    olderThanDays?: number;
    failedOnly?: boolean;
  }): Promise<number>;
}

/**
 * Connectivity checker interface
 */
export interface IConnectivityChecker {
  /**
   * Check if internet is available
   */
  isOnline(): Promise<boolean>;

  /**
   * Get last known connectivity status (synchronous)
   */
  getLastKnownStatus(): boolean;

  /**
   * Start monitoring connectivity
   * @param intervalMs - Check interval in milliseconds
   */
  startMonitoring(intervalMs?: number): void;

  /**
   * Stop monitoring connectivity
   */
  stopMonitoring(): void;

  /**
   * Subscribe to connectivity changes
   * @param event - Event type ('online' or 'offline')
   * @param listener - Callback function
   */
  on(event: 'online' | 'offline', listener: () => void): void;

  /**
   * Unsubscribe from connectivity changes
   */
  off(event: 'online' | 'offline', listener: () => void): void;
}
