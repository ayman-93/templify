/**
 * WhatsApp Service
 * Handles WhatsApp Web connection using Baileys library
 * Manages authentication, message sending, and session persistence
 */
import { app } from 'electron';
import path from 'path';
import { existsSync, mkdirSync, rmSync } from 'fs';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  WASocket,
  ConnectionState,
  proto,
  downloadMediaMessage,
} from '@whiskeysockets/baileys';
import * as QRCode from 'qrcode';
import { Boom } from '@hapi/boom';
import { loggers } from '../../../shared/utils/logger';
import { sendToRenderer } from '../window';

const logger = loggers.ipc;

// ============================================================================
// Types
// ============================================================================

export interface WhatsAppStatus {
  isConnected: boolean;
  phoneNumber: string | null;
  qrCode: string | null;
  isInitializing: boolean;
}

export interface SendMessageResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// ============================================================================
// WhatsApp Service Singleton
// ============================================================================

class WhatsAppService {
  private socket: WASocket | null = null;
  private qrCode: string | null = null;
  private phoneNumber: string | null = null;
  private isConnected: boolean = false;
  private isInitializing: boolean = false;
  private authFolder: string;

  constructor() {
    // Store auth state in app data directory
    const userDataPath = app.getPath('userData');
    this.authFolder = path.join(userDataPath, 'whatsapp-auth');
  }

  /**
   * Get the auth folder path
   */
  getAuthFolder(): string {
    return this.authFolder;
  }

  /**
   * Initialize WhatsApp connection
   * Starts the Baileys socket and handles authentication
   */
  async initialize(): Promise<void> {
    if (this.isInitializing) {
      logger.warn('WhatsApp initialization already in progress');
      return;
    }

    if (this.isConnected && this.socket) {
      logger.info('WhatsApp already connected');
      return;
    }

    this.isInitializing = true;
    logger.info('Initializing WhatsApp connection...');

    try {
      // Ensure auth folder exists
      if (!existsSync(this.authFolder)) {
        mkdirSync(this.authFolder, { recursive: true });
      }

      // Load auth state from files
      const { state, saveCreds } = await useMultiFileAuthState(this.authFolder);

      // Create WhatsApp socket
      this.socket = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        browser: ['Templify', 'Desktop', '1.0.0'],
        // Reduce logging noise
        logger: {
          level: 'silent',
          child: () => ({
            level: 'silent',
            trace: () => {},
            debug: () => {},
            info: () => {},
            warn: () => {},
            error: (msg: any) => logger.error('Baileys error', { msg }),
            fatal: (msg: any) => logger.error('Baileys fatal', { msg }),
            child: () => ({} as any),
          } as any),
          trace: () => {},
          debug: () => {},
          info: () => {},
          warn: () => {},
          error: (msg: any) => logger.error('Baileys error', { msg }),
          fatal: (msg: any) => logger.error('Baileys fatal', { msg }),
        } as any,
      });

      // Handle connection updates
      this.socket.ev.on('connection.update', (update: Partial<ConnectionState>) => {
        this.handleConnectionUpdate(update);
      });

      // Save credentials when updated
      this.socket.ev.on('creds.update', saveCreds);

    } catch (error) {
      logger.error('Failed to initialize WhatsApp', { error });
      this.isInitializing = false;
      throw error;
    }
  }

  /**
   * Handle connection state updates
   */
  private handleConnectionUpdate(update: Partial<ConnectionState>): void {
    const { connection, lastDisconnect, qr } = update;

    // QR code received - send to renderer
    if (qr) {
      logger.info('QR code received');
      QRCode.toDataURL(qr)
        .then((dataUrl) => {
          this.qrCode = dataUrl;
          sendToRenderer('whatsapp:qr', { qrCode: dataUrl });
        })
        .catch((err) => {
          logger.error('Failed to generate QR code image', { error: err });
        });
    }

    // Connection closed
    if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      logger.info('WhatsApp connection closed', { statusCode, shouldReconnect });

      this.isConnected = false;
      this.isInitializing = false;
      this.qrCode = null;

      if (statusCode === DisconnectReason.loggedOut) {
        // User logged out - clear auth and notify
        this.phoneNumber = null;
        this.clearAuthState();
        sendToRenderer('whatsapp:disconnected', { reason: 'logged_out' });
      } else if (shouldReconnect) {
        // Connection lost - try to reconnect
        logger.info('Attempting to reconnect...');
        setTimeout(() => this.initialize(), 3000);
      } else {
        sendToRenderer('whatsapp:disconnected', { reason: 'connection_lost' });
      }
    }

    // Connection opened
    if (connection === 'open') {
      logger.info('WhatsApp connected successfully');
      this.isConnected = true;
      this.isInitializing = false;
      this.qrCode = null;

      // Extract phone number from socket
      if (this.socket?.user?.id) {
        // Format: "966501234567:123@s.whatsapp.net"
        const jid = this.socket.user.id;
        this.phoneNumber = jid.split(':')[0] || jid.split('@')[0];
      }

      sendToRenderer('whatsapp:connected', {
        phoneNumber: this.phoneNumber,
      });
    }
  }

  /**
   * Get current connection status
   */
  getStatus(): WhatsAppStatus {
    return {
      isConnected: this.isConnected,
      phoneNumber: this.phoneNumber,
      qrCode: this.qrCode,
      isInitializing: this.isInitializing,
    };
  }

  /**
   * Disconnect and optionally clear session
   */
  async disconnect(clearSession: boolean = true): Promise<void> {
    logger.info('Disconnecting WhatsApp', { clearSession });

    if (this.socket) {
      try {
        await this.socket.logout();
      } catch (error) {
        logger.warn('WhatsApp logout error (ignored)', { error });
      }
      // Clean up event listeners before destroying socket
      this.socket.ev.removeAllListeners('connection.update');
      this.socket.ev.removeAllListeners('creds.update');
      this.socket.end(undefined);
      this.socket = null;
    }

    this.isConnected = false;
    this.isInitializing = false;
    this.qrCode = null;
    this.phoneNumber = null;

    if (clearSession) {
      this.clearAuthState();
    }

    sendToRenderer('whatsapp:disconnected', { reason: 'manual' });
  }

  /**
   * Clear stored auth state
   */
  private clearAuthState(): void {
    try {
      if (existsSync(this.authFolder)) {
        rmSync(this.authFolder, { recursive: true, force: true });
        logger.info('Auth state cleared');
      }
    } catch (error) {
      logger.error('Failed to clear auth state', { error });
    }
  }

  /**
   * Format phone number for WhatsApp JID
   * Accepts formats: +966501234567, 966501234567, 0501234567
   * Returns: 966501234567@s.whatsapp.net
   */
  formatPhoneNumber(phone: string): string | null {
    // Remove all non-digits except leading +
    let digits = phone.replace(/[^\d+]/g, '');

    // Remove leading +
    if (digits.startsWith('+')) {
      digits = digits.substring(1);
    }

    // Remove leading 00 (international prefix)
    if (digits.startsWith('00')) {
      digits = digits.substring(2);
    }

    // Remove leading 0 (local format) - assume Saudi Arabia if starts with 05
    if (digits.startsWith('05') && digits.length === 10) {
      digits = '966' + digits.substring(1);
    } else if (digits.startsWith('0')) {
      // For other countries, just remove the 0
      digits = digits.substring(1);
    }

    // Validate length (should be at least 10 digits with country code)
    if (digits.length < 10 || digits.length > 15) {
      return null;
    }

    return `${digits}@s.whatsapp.net`;
  }

  /**
   * Send a text message
   */
  async sendMessage(phone: string, text: string): Promise<SendMessageResult> {
    if (!this.socket || !this.isConnected) {
      return { success: false, error: 'WhatsApp not connected' };
    }

    const jid = this.formatPhoneNumber(phone);
    if (!jid) {
      return { success: false, error: 'Invalid phone number format' };
    }

    try {
      const result = await this.socket.sendMessage(jid, { text });
      return {
        success: true,
        messageId: result?.key?.id || undefined,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
      logger.error('Failed to send WhatsApp message', { phone, error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Send a document with optional caption
   */
  async sendDocument(
    phone: string,
    buffer: Buffer,
    filename: string,
    mimetype: string,
    caption?: string
  ): Promise<SendMessageResult> {
    if (!this.socket || !this.isConnected) {
      return { success: false, error: 'WhatsApp not connected' };
    }

    const jid = this.formatPhoneNumber(phone);
    if (!jid) {
      return { success: false, error: 'Invalid phone number format' };
    }

    try {
      const result = await this.socket.sendMessage(jid, {
        document: buffer,
        mimetype,
        fileName: filename,
        caption,
      });
      return {
        success: true,
        messageId: result?.key?.id || undefined,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send document';
      logger.error('Failed to send WhatsApp document', { phone, filename, error: errorMessage });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Check if a phone number exists on WhatsApp
   */
  async isOnWhatsApp(phone: string): Promise<boolean> {
    if (!this.socket || !this.isConnected) {
      return false;
    }

    const jid = this.formatPhoneNumber(phone);
    if (!jid) {
      return false;
    }

    try {
      const results = await this.socket.onWhatsApp(jid.split('@')[0]);
      const result = results?.[0];
      return result?.exists || false;
    } catch {
      return false;
    }
  }
}

// Export singleton instance
export const whatsappService = new WhatsAppService();
