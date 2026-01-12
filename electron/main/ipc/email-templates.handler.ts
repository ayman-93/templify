/**
 * Email Templates IPC Handler
 * Manages email templates for post-generation sending
 *
 * Channels:
 * - emailTemplates:list - List all templates
 * - emailTemplates:get - Get template by ID
 * - emailTemplates:create - Create new template
 * - emailTemplates:update - Update template
 * - emailTemplates:delete - Delete template
 * - emailTemplates:setDefault - Set as default template
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { loggers } from '../../../shared/utils/logger';

const logger = loggers.ipc;

// Types for IPC data
interface EmailTemplateData {
  name: string;
  subject: string;
  body: string;
  isDefault?: boolean;
}

/**
 * Register email template IPC handlers
 */
export function registerEmailTemplateHandlers(): void {
  logger.info('Registering email template handlers...');

  /**
   * emailTemplates:list - List all email templates
   */
  ipcMain.handle('emailTemplates:list', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const templates = await prisma.emailTemplate.findMany({
        orderBy: { createdAt: 'desc' },
      });

      return ipcSuccess({ templates });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * emailTemplates:get - Get template by ID
   */
  ipcMain.handle('emailTemplates:get', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const template = await prisma.emailTemplate.findUnique({
        where: { id },
      });

      if (!template) {
        return ipcError(new Error('Email template not found'));
      }

      return ipcSuccess({ template });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * emailTemplates:getDefault - Get default template
   */
  ipcMain.handle('emailTemplates:getDefault', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const template = await prisma.emailTemplate.findFirst({
        where: { isDefault: true },
      });

      return ipcSuccess({ template });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * emailTemplates:create - Create new email template
   */
  ipcMain.handle('emailTemplates:create', async (_event, data: EmailTemplateData) => {
    try {
      const { name, subject, body, isDefault } = data;

      // Validate inputs
      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return ipcError(new Error('Template name is required'));
      }
      if (!subject || typeof subject !== 'string' || subject.trim().length === 0) {
        return ipcError(new Error('Email subject is required'));
      }
      if (!body || typeof body !== 'string' || body.trim().length === 0) {
        return ipcError(new Error('Email body is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // If this is default, unset other defaults
      if (isDefault) {
        await prisma.emailTemplate.updateMany({
          data: { isDefault: false },
        });
      }

      const template = await prisma.emailTemplate.create({
        data: {
          name: name.trim(),
          subject: subject.trim(),
          body: body.trim(),
          isDefault: isDefault ?? false,
          updatedAt: new Date(),
        },
      });

      return ipcSuccess({
        template,
        message: 'Email template created',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * emailTemplates:update - Update email template
   */
  ipcMain.handle('emailTemplates:update', async (_event, id: string, data: Partial<EmailTemplateData>) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // If setting as default, unset other defaults
      if (data.isDefault) {
        await prisma.emailTemplate.updateMany({
          data: { isDefault: false },
        });
      }

      const template = await prisma.emailTemplate.update({
        where: { id },
        data: {
          ...(data.name && { name: data.name.trim() }),
          ...(data.subject && { subject: data.subject.trim() }),
          ...(data.body && { body: data.body.trim() }),
          ...(data.isDefault !== undefined && { isDefault: data.isDefault }),
          updatedAt: new Date(),
        },
      });

      return ipcSuccess({
        template,
        message: 'Email template updated',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * emailTemplates:delete - Delete email template
   */
  ipcMain.handle('emailTemplates:delete', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      await prisma.emailTemplate.delete({
        where: { id },
      });

      return ipcSuccess({
        message: 'Email template deleted',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * emailTemplates:setDefault - Set template as default
   */
  ipcMain.handle('emailTemplates:setDefault', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Unset all defaults
      await prisma.emailTemplate.updateMany({
        data: { isDefault: false },
      });

      // Set this one as default
      const template = await prisma.emailTemplate.update({
        where: { id },
        data: { isDefault: true },
      });

      return ipcSuccess({
        template,
        message: 'Email template set as default',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Email template handlers registered');
}
