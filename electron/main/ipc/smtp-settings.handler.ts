/**
 * SMTP Settings IPC Handler
 * Manages user-configurable SMTP settings for email sending
 *
 * Channels:
 * - smtp:save - Create or update SMTP settings
 * - smtp:get - Get active SMTP settings
 * - smtp:list - List all SMTP configurations
 * - smtp:delete - Delete SMTP settings
 * - smtp:test - Test SMTP connection
 * - smtp:setActive - Set a configuration as active
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { loggers } from '../../../shared/utils/logger';
import nodemailer from 'nodemailer';

const logger = loggers.ipc;

// Types for IPC data
interface SmtpSettingsData {
  id?: string;
  name?: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromEmail: string;
  fromName?: string;
}

/**
 * Register SMTP settings IPC handlers
 */
export function registerSmtpSettingsHandlers(): void {
  logger.info('Registering SMTP settings handlers...');

  /**
   * smtp:save - Create or update SMTP settings
   */
  ipcMain.handle('smtp:save', async (_event, data: SmtpSettingsData) => {
    try {
      const { id, name, host, port, secure, username, password, fromEmail, fromName } = data;

      // Validate required fields
      if (!host || typeof host !== 'string' || host.trim().length === 0) {
        return ipcError(new Error('SMTP host is required'));
      }
      if (!port || typeof port !== 'number') {
        return ipcError(new Error('SMTP port is required'));
      }
      if (!username || typeof username !== 'string') {
        return ipcError(new Error('SMTP username is required'));
      }
      if (!password || typeof password !== 'string') {
        return ipcError(new Error('SMTP password is required'));
      }
      if (!fromEmail || typeof fromEmail !== 'string') {
        return ipcError(new Error('From email is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      let smtpSettings;

      if (id) {
        // Update existing
        smtpSettings = await prisma.smtpSettings.update({
          where: { id },
          data: {
            name: name?.trim() || 'Default SMTP',
            host: host.trim(),
            port,
            secure: secure ?? false,
            username: username.trim(),
            password, // In production, encrypt this
            fromEmail: fromEmail.trim(),
            fromName: fromName?.trim() || null,
            updatedAt: new Date(),
          },
        });
      } else {
        // Deactivate other settings if this will be active
        await prisma.smtpSettings.updateMany({
          data: { isActive: false },
        });

        // Create new
        smtpSettings = await prisma.smtpSettings.create({
          data: {
            name: name?.trim() || 'Default SMTP',
            host: host.trim(),
            port,
            secure: secure ?? false,
            username: username.trim(),
            password,
            fromEmail: fromEmail.trim(),
            fromName: fromName?.trim() || null,
            isActive: true,
            updatedAt: new Date(),
          },
        });
      }

      // Don't return password in response
      const { password: _, ...safeSettings } = smtpSettings;

      return ipcSuccess({
        smtpSettings: safeSettings,
        message: id ? 'SMTP settings updated' : 'SMTP settings created',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * smtp:get - Get active SMTP settings
   */
  ipcMain.handle('smtp:get', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const smtpSettings = await prisma.smtpSettings.findFirst({
        where: { isActive: true },
      });

      if (!smtpSettings) {
        return ipcSuccess({ smtpSettings: null, configured: false });
      }

      // Don't return password
      const { password: _, ...safeSettings } = smtpSettings;

      return ipcSuccess({
        smtpSettings: safeSettings,
        configured: true,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * smtp:list - List all SMTP configurations
   */
  ipcMain.handle('smtp:list', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const smtpSettingsList = await prisma.smtpSettings.findMany({
        orderBy: { createdAt: 'desc' },
      });

      // Don't return passwords
      const safeList = smtpSettingsList.map(({ password: _, ...settings }) => settings);

      return ipcSuccess({ smtpSettings: safeList });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * smtp:delete - Delete SMTP settings
   */
  ipcMain.handle('smtp:delete', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('SMTP settings ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      await prisma.smtpSettings.delete({
        where: { id },
      });

      return ipcSuccess({
        message: 'SMTP settings deleted',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * smtp:test - Test SMTP connection
   */
  ipcMain.handle('smtp:test', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('SMTP settings ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const smtpSettings = await prisma.smtpSettings.findUnique({
        where: { id },
      });

      if (!smtpSettings) {
        return ipcError(new Error('SMTP settings not found'));
      }

      // Create nodemailer transporter
      const transporter = nodemailer.createTransport({
        host: smtpSettings.host,
        port: smtpSettings.port,
        secure: smtpSettings.secure,
        auth: {
          user: smtpSettings.username,
          pass: smtpSettings.password,
        },
      });

      // Verify connection
      await transporter.verify();

      // Update lastTestedAt
      await prisma.smtpSettings.update({
        where: { id },
        data: { lastTestedAt: new Date() },
      });

      return ipcSuccess({
        success: true,
        message: 'SMTP connection successful',
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Connection failed';
      return ipcSuccess({
        success: false,
        message: `SMTP connection failed: ${errorMessage}`,
      });
    }
  });

  /**
   * smtp:setActive - Set a configuration as active
   */
  ipcMain.handle('smtp:setActive', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('SMTP settings ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Deactivate all
      await prisma.smtpSettings.updateMany({
        data: { isActive: false },
      });

      // Activate selected
      const smtpSettings = await prisma.smtpSettings.update({
        where: { id },
        data: { isActive: true },
      });

      const { password: _, ...safeSettings } = smtpSettings;

      return ipcSuccess({
        smtpSettings: safeSettings,
        message: 'SMTP settings activated',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * smtp:getWithPassword - Get SMTP settings including password (internal use only)
   * Used by email sending handler
   */
  ipcMain.handle('smtp:getWithPassword', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const smtpSettings = await prisma.smtpSettings.findFirst({
        where: { isActive: true },
      });

      return ipcSuccess({ smtpSettings });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('SMTP settings handlers registered');
}
