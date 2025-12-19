/**
 * Notification Channel Factory
 * Creates and manages notification channel adapters
 */
import type { INotificationChannel } from '@shared/core/interfaces/notification.interface';
import type { ChannelType, EmailConfig, SmsConfig, WhatsAppConfig } from '@shared/shared/types';
import { getConfig } from '@shared/shared/config';
import { getEmailChannel } from './email-channel.adapter';
import { getSmsChannel } from './sms-channel.adapter';
import { getWhatsAppChannel } from './whatsapp-channel.adapter';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.notification;

/**
 * Channel configuration union type
 */
export type ChannelConfig = EmailConfig | SmsConfig | WhatsAppConfig;

/**
 * Notification Channel Factory
 * Creates appropriate channel adapter based on type
 */
export class NotificationChannelFactory {
  private static channels: Map<ChannelType, INotificationChannel> = new Map();

  /**
   * Create or get a notification channel adapter
   * @param type - Channel type (EMAIL, SMS, WHATSAPP)
   * @param config - Optional channel configuration (uses env config if not provided)
   * @returns The notification channel adapter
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
      case 'EMAIL':
        const emailConfig = (config as EmailConfig) || appConfig.notifications?.email;
        channel = getEmailChannel(emailConfig);
        break;

      case 'SMS':
        const smsConfig = (config as SmsConfig) || appConfig.notifications?.sms;
        channel = getSmsChannel(smsConfig);
        break;

      case 'WHATSAPP':
        const whatsappConfig = (config as WhatsAppConfig) || appConfig.notifications?.whatsapp;
        channel = getWhatsAppChannel(whatsappConfig);
        break;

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
   */
  static getAvailableChannels(): ChannelType[] {
    const available: ChannelType[] = [];

    // Try to create each channel and check if configured
    const channelTypes: ChannelType[] = ['EMAIL', 'SMS', 'WHATSAPP'];

    for (const type of channelTypes) {
      try {
        const channel = this.create(type);
        if (channel.isConfigured()) {
          available.push(type);
        }
      } catch {
        // Channel creation failed, skip it
      }
    }

    return available;
  }

  /**
   * Check if a specific channel is available
   */
  static isAvailable(type: ChannelType): boolean {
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
