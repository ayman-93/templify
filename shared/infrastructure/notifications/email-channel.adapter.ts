/**
 * Email Channel Adapter
 * Implements email notification delivery using nodemailer
 */
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { INotificationChannel } from '@shared/core/interfaces/notification.interface';
import type {
  ChannelType,
  NotificationPayload,
  NotificationResult,
  EmailConfig,
} from '@shared/shared/types';
// NotificationError available for future enhanced error handling
import type { NotificationError as _NotificationError } from '@shared/shared/errors/app-error';
import { loggers } from '@shared/shared/utils/logger';
import path from 'path';

const logger = loggers.notification;

/**
 * Email Channel Adapter
 * Uses nodemailer for SMTP email delivery
 */
export class EmailChannelAdapter implements INotificationChannel {
  readonly type: ChannelType = 'EMAIL';
  readonly requiresInternet: boolean = true;

  private transporter: Transporter | null = null;
  private config: EmailConfig | null = null;

  constructor(config?: EmailConfig) {
    if (config) {
      this.configure(config);
    }
  }

  /**
   * Configure the email channel
   */
  configure(config: EmailConfig): void {
    this.config = config;
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure ?? false,
      auth: {
        user: config.auth.user,
        pass: config.auth.pass,
      },
    });

    logger.info('Email channel configured', {
      host: config.host,
      port: config.port,
      from: config.from,
    });
  }

  /**
   * Check if the channel is configured
   */
  isConfigured(): boolean {
    return this.transporter !== null && this.config !== null;
  }

  /**
   * Send an email notification
   */
  async send(payload: NotificationPayload): Promise<NotificationResult> {
    if (!this.isConfigured() || !this.transporter || !this.config) {
      return {
        success: false,
        error: 'Email channel is not configured',
        retryable: false,
      };
    }

    try {
      logger.debug('Sending email', {
        to: payload.recipient,
        subject: payload.subject,
      });

      const mailOptions: nodemailer.SendMailOptions = {
        from: this.config.from,
        to: payload.recipient,
        subject: payload.subject || 'Notification',
        html: payload.body,
        attachments: payload.attachments?.map((filePath) => ({
          path: filePath,
          filename: path.basename(filePath),
        })),
      };

      const info = await this.transporter.sendMail(mailOptions);

      logger.info('Email sent successfully', {
        messageId: info.messageId,
        to: payload.recipient,
      });

      return {
        success: true,
        messageId: info.messageId,
        retryable: false,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const isRetryable = this.isNetworkError(error);

      logger.error('Failed to send email', {
        error: errorMessage,
        to: payload.recipient,
        retryable: isRetryable,
      });

      return {
        success: false,
        error: errorMessage,
        retryable: isRetryable,
      };
    }
  }

  /**
   * Test SMTP connection
   */
  async testConnection(): Promise<boolean> {
    if (!this.transporter) {
      logger.warn('Cannot test connection: Email channel not configured');
      return false;
    }

    try {
      await this.transporter.verify();
      logger.info('Email SMTP connection verified');
      return true;
    } catch (error) {
      logger.error('Email SMTP connection failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return false;
    }
  }

  /**
   * Check if an error is a network-related error (retryable)
   */
  private isNetworkError(error: unknown): boolean {
    if (error instanceof Error) {
      const networkErrorCodes = [
        'ECONNREFUSED',
        'ETIMEDOUT',
        'ENOTFOUND',
        'ENETUNREACH',
        'EHOSTUNREACH',
        'ECONNRESET',
        'EPIPE',
        'EAI_AGAIN',
      ];

      const message = error.message.toUpperCase();
      return networkErrorCodes.some((code) => message.includes(code));
    }
    return false;
  }
}

/**
 * Singleton instance
 */
let emailChannelInstance: EmailChannelAdapter | null = null;

/**
 * Get the email channel adapter instance (singleton)
 */
export function getEmailChannel(config?: EmailConfig): EmailChannelAdapter {
  if (!emailChannelInstance) {
    emailChannelInstance = new EmailChannelAdapter(config);
  } else if (config) {
    emailChannelInstance.configure(config);
  }
  return emailChannelInstance;
}

/**
 * Reset the email channel instance (for testing)
 */
export function resetEmailChannel(): void {
  emailChannelInstance = null;
}
