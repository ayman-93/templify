/**
 * SMS Channel Adapter (Stub)
 * Placeholder for SMS notification delivery
 * Ready for future implementation with Twilio or other providers
 */
import type { INotificationChannel } from '@shared/core/interfaces/notification.interface';
import type {
  ChannelType,
  NotificationPayload,
  NotificationResult,
  SmsConfig,
} from '@shared/shared/types';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.notification;

/**
 * SMS Channel Adapter (Stub Implementation)
 * Returns "not configured" for all operations
 */
export class SmsChannelAdapter implements INotificationChannel {
  readonly type: ChannelType = 'SMS';
  readonly requiresInternet: boolean = true;

  private config: SmsConfig | null = null;

  constructor(config?: SmsConfig) {
    if (config) {
      this.configure(config);
    }
  }

  /**
   * Configure the SMS channel
   */
  configure(config: SmsConfig): void {
    this.config = config;
    logger.info('SMS channel configured (stub)', {
      provider: config.provider,
      from: config.from,
    });
  }

  /**
   * Check if the channel is configured
   */
  isConfigured(): boolean {
    return this.config !== null;
  }

  /**
   * Send an SMS notification (stub)
   */
  async send(payload: NotificationPayload): Promise<NotificationResult> {
    logger.warn('SMS channel is a stub implementation', {
      to: payload.recipient,
    });

    // Stub: Return not configured error
    return {
      success: false,
      error: 'SMS channel is not implemented. Configure a provider (Twilio, Nexmo) to enable SMS.',
      retryable: false,
    };

    // Future implementation would look like:
    // if (!this.isConfigured() || !this.config) {
    //   return { success: false, error: 'SMS channel not configured', retryable: false };
    // }
    //
    // switch (this.config.provider) {
    //   case 'twilio':
    //     return this.sendViaTwilio(payload);
    //   case 'nexmo':
    //     return this.sendViaNexmo(payload);
    //   default:
    //     return { success: false, error: 'Unknown SMS provider', retryable: false };
    // }
  }

  /**
   * Test SMS connection (stub)
   */
  async testConnection(): Promise<boolean> {
    logger.warn('SMS testConnection is a stub - always returns false');
    return false;
  }

  // Future implementation methods:
  // private async sendViaTwilio(payload: NotificationPayload): Promise<NotificationResult> { ... }
  // private async sendViaNexmo(payload: NotificationPayload): Promise<NotificationResult> { ... }
}

/**
 * Singleton instance
 */
let smsChannelInstance: SmsChannelAdapter | null = null;

/**
 * Get the SMS channel adapter instance (singleton)
 */
export function getSmsChannel(config?: SmsConfig): SmsChannelAdapter {
  if (!smsChannelInstance) {
    smsChannelInstance = new SmsChannelAdapter(config);
  } else if (config) {
    smsChannelInstance.configure(config);
  }
  return smsChannelInstance;
}

/**
 * Reset the SMS channel instance (for testing)
 */
export function resetSmsChannel(): void {
  smsChannelInstance = null;
}
