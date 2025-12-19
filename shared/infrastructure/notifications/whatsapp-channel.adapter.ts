/**
 * WhatsApp Channel Adapter (Stub)
 * Placeholder for WhatsApp notification delivery
 * Ready for future implementation with WhatsApp Business API
 */
import type { INotificationChannel } from '@shared/core/interfaces/notification.interface';
import type {
  ChannelType,
  NotificationPayload,
  NotificationResult,
  WhatsAppConfig,
} from '@shared/shared/types';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.notification;

/**
 * WhatsApp Channel Adapter (Stub Implementation)
 * Returns "not configured" for all operations
 */
export class WhatsAppChannelAdapter implements INotificationChannel {
  readonly type: ChannelType = 'WHATSAPP';
  readonly requiresInternet: boolean = true;

  private config: WhatsAppConfig | null = null;

  constructor(config?: WhatsAppConfig) {
    if (config) {
      this.configure(config);
    }
  }

  /**
   * Configure the WhatsApp channel
   */
  configure(config: WhatsAppConfig): void {
    this.config = config;
    logger.info('WhatsApp channel configured (stub)', {
      phoneNumberId: config.phoneNumberId,
    });
  }

  /**
   * Check if the channel is configured
   */
  isConfigured(): boolean {
    return this.config !== null;
  }

  /**
   * Send a WhatsApp notification (stub)
   */
  async send(payload: NotificationPayload): Promise<NotificationResult> {
    logger.warn('WhatsApp channel is a stub implementation', {
      to: payload.recipient,
    });

    // Stub: Return not configured error
    return {
      success: false,
      error: 'WhatsApp channel is not implemented. Configure WhatsApp Business API to enable.',
      retryable: false,
    };

    // Future implementation would look like:
    // if (!this.isConfigured() || !this.config) {
    //   return { success: false, error: 'WhatsApp channel not configured', retryable: false };
    // }
    //
    // const response = await fetch(
    //   `https://graph.facebook.com/v17.0/${this.config.phoneNumberId}/messages`,
    //   {
    //     method: 'POST',
    //     headers: {
    //       'Authorization': `Bearer ${this.config.apiKey}`,
    //       'Content-Type': 'application/json',
    //     },
    //     body: JSON.stringify({
    //       messaging_product: 'whatsapp',
    //       to: payload.recipient,
    //       type: 'text',
    //       text: { body: payload.body },
    //     }),
    //   }
    // );
    //
    // const data = await response.json();
    // return { success: response.ok, messageId: data.messages?.[0]?.id };
  }

  /**
   * Test WhatsApp connection (stub)
   */
  async testConnection(): Promise<boolean> {
    logger.warn('WhatsApp testConnection is a stub - always returns false');
    return false;
  }
}

/**
 * Singleton instance
 */
let whatsappChannelInstance: WhatsAppChannelAdapter | null = null;

/**
 * Get the WhatsApp channel adapter instance (singleton)
 */
export function getWhatsAppChannel(config?: WhatsAppConfig): WhatsAppChannelAdapter {
  if (!whatsappChannelInstance) {
    whatsappChannelInstance = new WhatsAppChannelAdapter(config);
  } else if (config) {
    whatsappChannelInstance.configure(config);
  }
  return whatsappChannelInstance;
}

/**
 * Reset the WhatsApp channel instance (for testing)
 */
export function resetWhatsAppChannel(): void {
  whatsappChannelInstance = null;
}
