/**
 * Notification Channel Factory
 * Creates and manages notification channel adapters
 *
 * Note: Currently only EMAIL is implemented. SMS and WhatsApp are
 * reserved for future implementation.
 */
import type { INotificationChannel } from '@shared/core/interfaces/notification.interface';
import type { ChannelType, EmailConfig } from '@shared/types';
import { getConfig } from '@shared/config';
import { getEmailChannel } from './email-channel.adapter';
import { loggers } from '@shared/utils/logger';

const logger = loggers.notification;

/**
 * Channel configuration type (currently EMAIL-only)
 */
export type ChannelConfig = EmailConfig;

/**
 * Notification Channel Factory
 * Creates appropriate channel adapter based on type
 */
export class NotificationChannelFactory {
  private static channels: Map<ChannelType, INotificationChannel> = new Map();

  /**
   * Create or get a notification channel adapter
   * @param type - Channel type (currently only EMAIL is implemented)
   * @param config - Optional channel configuration (uses env config if not provided)
   * @returns The notification channel adapter
   * @throws Error if channel type is not implemented
   */
  static create(type: ChannelType, config?: ChannelConfig): INotificationChannel {
    // Check if we already have this channel
    const existingChannel = this.channels.get(type);
    if (existingChannel && !config) {
      return existingChannel;
    }

    // Get config from environment if not provided
    const appConfig = getConfig();
    let channel: INotificationChannel;

    switch (type) {
      case 'EMAIL': {
        const emailConfig = (config as EmailConfig) || appConfig.notifications?.email;
        channel = getEmailChannel(emailConfig);
        break;
      }

      case 'SMS':
      case 'WHATSAPP':
        throw new Error(`${type} channel is not yet implemented`);

      default:
        throw new Error(`Unknown channel type: ${type}`);
    }

    // Cache the channel
    this.channels.set(type, channel);
    logger.debug('Created notification channel', { type, configured: channel.isConfigured() });

    return channel;
  }

  /**
   * Get a channel if it exists (without creating)
   */
  static get(type: ChannelType): INotificationChannel | null {
    return this.channels.get(type) || null;
  }

  /**
   * Get all available (configured) channels
   * Currently only EMAIL is supported
   */
  static getAvailableChannels(): ChannelType[] {
    const available: ChannelType[] = [];

    // Only check EMAIL since it's the only implemented channel
    try {
      const channel = this.create('EMAIL');
      if (channel.isConfigured()) {
        available.push('EMAIL');
      }
    } catch {
      // Channel creation failed, skip it
    }

    return available;
  }

  /**
   * Check if a specific channel is available
   */
  static isAvailable(type: ChannelType): boolean {
    // Only EMAIL is currently implemented
    if (type !== 'EMAIL') {
      return false;
    }

    try {
      const channel = this.create(type);
      return channel.isConfigured();
    } catch {
      return false;
    }
  }

  /**
   * Reset all cached channels (for testing)
   */
  static reset(): void {
    this.channels.clear();
    logger.debug('Reset all notification channels');
  }
}
