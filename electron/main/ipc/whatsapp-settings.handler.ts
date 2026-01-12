/**
 * WhatsApp Settings IPC Handler
 * Handles WhatsApp authentication, connection status, and settings
 *
 * Channels:
 * - whatsapp:getStatus - Get current connection status
 * - whatsapp:startAuth - Initialize connection and start QR generation
 * - whatsapp:disconnect - Disconnect and clear session
 * - whatsapp:testSend - Send a test message
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { whatsappService, WhatsAppStatus } from '../services/whatsapp.service';
import { loggers } from '../../../shared/utils/logger';

const logger = loggers.ipc;

/**
 * Register WhatsApp settings IPC handlers
 */
export function registerWhatsAppSettingsHandlers(): void {
  logger.info('Registering WhatsApp settings handlers...');

  /**
   * whatsapp:getStatus - Get current connection status
   * Returns: { isConnected, phoneNumber, qrCode, isInitializing }
   */
  ipcMain.handle('whatsapp:getStatus', async () => {
    try {
      const status = whatsappService.getStatus();
      return ipcSuccess<WhatsAppStatus>(status);
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * whatsapp:startAuth - Initialize WhatsApp connection
   * Starts the Baileys client and begins QR code generation
   * QR codes are sent to renderer via 'whatsapp:qr' event
   */
  ipcMain.handle('whatsapp:startAuth', async () => {
    try {
      const status = whatsappService.getStatus();

      // Already connected
      if (status.isConnected) {
        return ipcSuccess({
          message: 'Already connected',
          phoneNumber: status.phoneNumber,
        });
      }

      // Already initializing
      if (status.isInitializing) {
        return ipcSuccess({
          message: 'Authentication in progress',
          qrCode: status.qrCode,
        });
      }

      // Start initialization
      await whatsappService.initialize();

      return ipcSuccess({
        message: 'Authentication started. Please scan the QR code.',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * whatsapp:disconnect - Disconnect WhatsApp and clear session
   */
  ipcMain.handle('whatsapp:disconnect', async () => {
    try {
      await whatsappService.disconnect(true);
      return ipcSuccess({
        message: 'WhatsApp disconnected successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * whatsapp:testSend - Send a test message to verify connection
   * @param phone - Phone number to send test message to
   */
  ipcMain.handle('whatsapp:testSend', async (_event, phone: string) => {
    try {
      if (!phone) {
        return ipcError(new Error('Phone number is required'));
      }

      const status = whatsappService.getStatus();
      if (!status.isConnected) {
        return ipcError(new Error('WhatsApp not connected'));
      }

      // Send test message
      const result = await whatsappService.sendMessage(
        phone,
        '✅ Test message from Templify - WhatsApp integration is working!'
      );

      if (!result.success) {
        return ipcError(new Error(result.error || 'Failed to send test message'));
      }

      return ipcSuccess({
        message: 'Test message sent successfully',
        messageId: result.messageId,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * whatsapp:checkNumber - Check if a phone number exists on WhatsApp
   * @param phone - Phone number to check
   */
  ipcMain.handle('whatsapp:checkNumber', async (_event, phone: string) => {
    try {
      if (!phone) {
        return ipcError(new Error('Phone number is required'));
      }

      const status = whatsappService.getStatus();
      if (!status.isConnected) {
        return ipcError(new Error('WhatsApp not connected'));
      }

      const exists = await whatsappService.isOnWhatsApp(phone);

      return ipcSuccess({
        phone,
        exists,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('WhatsApp settings handlers registered');
}
