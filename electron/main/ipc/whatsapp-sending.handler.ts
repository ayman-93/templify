/**
 * WhatsApp Sending IPC Handler
 * Handles sending WhatsApp messages for generated documents
 *
 * Channels:
 * - whatsapp:sendForJob - Send messages for all documents in a job
 * - whatsapp:sendSingle - Send message for a single document
 * - whatsapp:getJobStatus - Get WhatsApp sending status for a job
 * - whatsapp:getJobHistory - Get WhatsApp sending history for a job
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { sendToRenderer } from '../window';
import { whatsappService } from '../services/whatsapp.service';
import { loggers } from '../../../shared/utils/logger';
import { parseJson } from '../../../shared/utils/sqlite-json';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';

const logger = loggers.ipc;

// Types for IPC data
interface SendWhatsAppForJobRequest {
  jobId: string;
  phoneColumnName: string;
  message: string;
  attachDocument: boolean;
}

interface SendSingleWhatsAppRequest {
  documentId: string;
  phoneNumber: string;
  message: string;
  attachDocument: boolean;
}

/**
 * Apply placeholders to template text
 * Replaces {placeholder} with values from rowData
 */
function applyPlaceholders(
  template: string,
  rowData: Record<string, unknown>,
  mappingConfig: Record<string, string>
): string {
  let result = template;

  // Replace placeholders based on mapping
  for (const [placeholder, columnName] of Object.entries(mappingConfig)) {
    const value = rowData[columnName] ?? '';
    result = result.replace(
      new RegExp(`\\{${placeholder}\\}`, 'g'),
      String(value)
    );
  }

  // Also replace any direct column name placeholders
  for (const [columnName, value] of Object.entries(rowData)) {
    result = result.replace(
      new RegExp(`\\{${columnName}\\}`, 'g'),
      String(value ?? '')
    );
  }

  return result;
}

// Delay between messages to avoid rate limiting
const MESSAGE_DELAY_MS = 2000;

/**
 * Sleep for a specified duration
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Register WhatsApp sending IPC handlers
 */
export function registerWhatsAppSendingHandlers(): void {
  logger.info('Registering WhatsApp sending handlers...');

  /**
   * whatsapp:sendForJob - Send WhatsApp messages for all documents in a job
   */
  ipcMain.handle('whatsapp:sendForJob', async (_event, data: SendWhatsAppForJobRequest) => {
    try {
      const { jobId, phoneColumnName, message, attachDocument } = data;

      // Validate inputs
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }
      if (!phoneColumnName) {
        return ipcError(new Error('Phone column name is required'));
      }
      if (!message) {
        return ipcError(new Error('Message is required'));
      }

      // Check WhatsApp connection
      const status = whatsappService.getStatus();
      if (!status.isConnected) {
        return ipcError(new Error('WhatsApp not connected. Please connect from Settings first.'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Get job with documents and mapping
      const job = await prisma.generationJob.findUnique({
        where: { id: jobId },
        include: {
          documents: {
            orderBy: { rowIndex: 'asc' },
          },
          mapping: true,
        },
      });

      if (!job) {
        return ipcError(new Error('Job not found'));
      }

      if (job.documents.length === 0) {
        return ipcError(new Error('No documents found for this job'));
      }

      // Parse mapping config
      const mappingConfig = parseJson<Record<string, string>>(job.mapping.mappingConfig as string, {});

      // Track results
      let whatsappSent = 0;
      let whatsappFailed = 0;
      const errors: Array<{ rowIndex: number; phone: string; error: string }> = [];
      const total = job.documents.length;

      // Process each document
      for (let i = 0; i < job.documents.length; i++) {
        const doc = job.documents[i];
        const rowData = parseJson<Record<string, unknown>>(doc.rowData as string, {});
        const phoneNumber = String(rowData[phoneColumnName] ?? '').trim();

        // Send progress update
        sendToRenderer('whatsapp:progress', {
          jobId,
          current: i + 1,
          total,
          whatsappSent,
          whatsappFailed,
        });

        // Validate phone number
        const formattedPhone = whatsappService.formatPhoneNumber(phoneNumber);
        if (!phoneNumber || !formattedPhone) {
          whatsappFailed++;
          const errorMsg = 'Invalid or missing phone number';
          errors.push({
            rowIndex: doc.rowIndex,
            phone: phoneNumber || '(empty)',
            error: errorMsg,
          });
          // Record failed attempt in NotificationLog
          await prisma.notificationLog.create({
            data: {
              jobId,
              rowIndex: doc.rowIndex,
              channelType: 'WHATSAPP',
              recipient: phoneNumber || '(empty)',
              status: 'FAILED',
              errorMessage: errorMsg,
            },
          });
          continue;
        }

        try {
          // Apply placeholders to message
          const finalMessage = applyPlaceholders(message, rowData, mappingConfig);

          let result;

          // Send document with caption or just text
          if (attachDocument && doc.filePath) {
            // Handle local file paths
            if (!doc.filePath.startsWith('http') && existsSync(doc.filePath)) {
              const fileBuffer = await readFile(doc.filePath);
              const mimetype = doc.fileName.endsWith('.pdf')
                ? 'application/pdf'
                : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

              result = await whatsappService.sendDocument(
                phoneNumber,
                fileBuffer,
                doc.fileName,
                mimetype,
                finalMessage
              );
            } else {
              // File doesn't exist or is remote - send text only with note
              result = await whatsappService.sendMessage(
                phoneNumber,
                finalMessage + '\n\n(Document attachment unavailable)'
              );
            }
          } else {
            // Send text message only
            result = await whatsappService.sendMessage(phoneNumber, finalMessage);
          }

          if (result.success) {
            whatsappSent++;
            // Record successful send in NotificationLog
            await prisma.notificationLog.create({
              data: {
                jobId,
                rowIndex: doc.rowIndex,
                channelType: 'WHATSAPP',
                recipient: phoneNumber,
                status: 'SENT',
              },
            });
            logger.debug('WhatsApp message sent', { rowIndex: doc.rowIndex, to: phoneNumber });
          } else {
            whatsappFailed++;
            const errorMessage = result.error || 'Failed to send message';
            errors.push({
              rowIndex: doc.rowIndex,
              phone: phoneNumber,
              error: errorMessage,
            });
            // Record failed send in NotificationLog
            await prisma.notificationLog.create({
              data: {
                jobId,
                rowIndex: doc.rowIndex,
                channelType: 'WHATSAPP',
                recipient: phoneNumber,
                status: 'FAILED',
                errorMessage,
              },
            });
            logger.error('Failed to send WhatsApp message', { rowIndex: doc.rowIndex, error: errorMessage });
          }

          // Add delay between messages to avoid rate limiting
          if (i < job.documents.length - 1) {
            await sleep(MESSAGE_DELAY_MS);
          }
        } catch (error) {
          whatsappFailed++;
          const errorMessage = error instanceof Error ? error.message : 'Failed to send message';
          errors.push({
            rowIndex: doc.rowIndex,
            phone: phoneNumber,
            error: errorMessage,
          });
          // Record failed send in NotificationLog
          await prisma.notificationLog.create({
            data: {
              jobId,
              rowIndex: doc.rowIndex,
              channelType: 'WHATSAPP',
              recipient: phoneNumber,
              status: 'FAILED',
              errorMessage,
            },
          });
          logger.error('Failed to send WhatsApp message', { rowIndex: doc.rowIndex, error: errorMessage });
        }
      }

      // Update job with WhatsApp counts
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          whatsappColumnName: phoneColumnName,
          whatsappSent,
          whatsappFailed,
        },
      });

      // Send final progress
      sendToRenderer('whatsapp:complete', {
        jobId,
        total,
        whatsappSent,
        whatsappFailed,
        errors,
      });

      return ipcSuccess({
        total,
        sent: whatsappSent,
        failed: whatsappFailed,
        errors,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * whatsapp:sendSingle - Send WhatsApp message for a single document
   */
  ipcMain.handle('whatsapp:sendSingle', async (_event, data: SendSingleWhatsAppRequest) => {
    try {
      const { documentId, phoneNumber, message, attachDocument } = data;

      // Validate inputs
      if (!documentId) {
        return ipcError(new Error('Document ID is required'));
      }
      if (!phoneNumber) {
        return ipcError(new Error('Phone number is required'));
      }
      if (!message) {
        return ipcError(new Error('Message is required'));
      }

      // Validate phone number format
      const formattedPhone = whatsappService.formatPhoneNumber(phoneNumber);
      if (!formattedPhone) {
        return ipcError(new Error('Invalid phone number format'));
      }

      // Check WhatsApp connection
      const status = whatsappService.getStatus();
      if (!status.isConnected) {
        return ipcError(new Error('WhatsApp not connected'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Get document with job and mapping
      const document = await prisma.generatedDocument.findUnique({
        where: { id: documentId },
        include: {
          job: {
            include: {
              mapping: true,
            },
          },
        },
      });

      if (!document) {
        return ipcError(new Error('Document not found'));
      }

      // Parse data
      const rowData = parseJson<Record<string, unknown>>(document.rowData as string, {});
      const mappingConfig = parseJson<Record<string, string>>(document.job.mapping.mappingConfig as string, {});

      // Apply placeholders
      const finalMessage = applyPlaceholders(message, rowData, mappingConfig);

      let result;

      // Send document with caption or just text
      if (attachDocument && document.filePath) {
        if (!document.filePath.startsWith('http') && existsSync(document.filePath)) {
          const fileBuffer = await readFile(document.filePath);
          const mimetype = document.fileName.endsWith('.pdf')
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

          result = await whatsappService.sendDocument(
            phoneNumber,
            fileBuffer,
            document.fileName,
            mimetype,
            finalMessage
          );
        } else {
          result = await whatsappService.sendMessage(
            phoneNumber,
            finalMessage + '\n\n(Document attachment unavailable)'
          );
        }
      } else {
        result = await whatsappService.sendMessage(phoneNumber, finalMessage);
      }

      if (!result.success) {
        // Record failed send
        await prisma.notificationLog.create({
          data: {
            jobId: document.jobId,
            rowIndex: document.rowIndex,
            channelType: 'WHATSAPP',
            recipient: phoneNumber,
            status: 'FAILED',
            errorMessage: result.error,
          },
        });
        return ipcError(new Error(result.error || 'Failed to send message'));
      }

      // Record successful send in NotificationLog
      await prisma.notificationLog.create({
        data: {
          jobId: document.jobId,
          rowIndex: document.rowIndex,
          channelType: 'WHATSAPP',
          recipient: phoneNumber,
          status: 'SENT',
        },
      });

      logger.debug('Single WhatsApp message sent', { documentId, to: phoneNumber });

      return ipcSuccess({
        success: true,
        message: 'WhatsApp message sent successfully',
        messageId: result.messageId,
      });
    } catch (error) {
      const { prisma: prismaForError } = await import('../../../shared/lib/prisma');

      // Try to record failure in NotificationLog
      if (data.documentId) {
        const doc = await prismaForError.generatedDocument.findUnique({
          where: { id: data.documentId },
          select: { jobId: true, rowIndex: true },
        });
        if (doc) {
          await prismaForError.notificationLog.create({
            data: {
              jobId: doc.jobId,
              rowIndex: doc.rowIndex,
              channelType: 'WHATSAPP',
              recipient: data.phoneNumber || '(unknown)',
              status: 'FAILED',
              errorMessage: error instanceof Error ? error.message : 'Failed to send message',
            },
          });
        }
      }

      return ipcError(error);
    }
  });

  /**
   * whatsapp:getJobStatus - Get WhatsApp sending status for a job
   */
  ipcMain.handle('whatsapp:getJobStatus', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const job = await prisma.generationJob.findUnique({
        where: { id: jobId },
        select: {
          id: true,
          whatsappColumnName: true,
          whatsappSent: true,
          whatsappFailed: true,
          mapping: {
            select: {
              phoneColumn: true,
            },
          },
          _count: {
            select: { documents: true },
          },
        },
      });

      if (!job) {
        return ipcError(new Error('Job not found'));
      }

      const totalDocuments = job._count.documents;
      const whatsappPending = totalDocuments - job.whatsappSent - job.whatsappFailed;

      // Use job.whatsappColumnName (from previous send) or mapping.phoneColumn (from mapping step)
      const phoneColumnName = job.whatsappColumnName || job.mapping?.phoneColumn || null;

      return ipcSuccess({
        jobId: job.id,
        phoneColumnName,
        totalDocuments,
        whatsappSent: job.whatsappSent,
        whatsappFailed: job.whatsappFailed,
        whatsappPending: whatsappPending > 0 ? whatsappPending : 0,
        hasPhoneColumn: !!phoneColumnName,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * whatsapp:getJobHistory - Get WhatsApp sending history for a job from NotificationLog
   */
  ipcMain.handle('whatsapp:getJobHistory', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Get all notification logs for this job (WHATSAPP channel only)
      const logs = await prisma.notificationLog.findMany({
        where: {
          jobId,
          channelType: 'WHATSAPP',
        },
        orderBy: [
          { rowIndex: 'asc' },
          { sentAt: 'desc' },
        ],
        select: {
          id: true,
          rowIndex: true,
          recipient: true,
          status: true,
          errorMessage: true,
          sentAt: true,
        },
      });

      // Get summary counts
      const sentCount = logs.filter((l) => l.status === 'SENT').length;
      const failedCount = logs.filter((l) => l.status === 'FAILED').length;

      return ipcSuccess({
        jobId,
        logs,
        summary: {
          total: logs.length,
          sent: sentCount,
          failed: failedCount,
        },
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('WhatsApp sending handlers registered');
}
