/**
 * Email Sending IPC Handler
 * Handles sending emails for generated documents
 *
 * Channels:
 * - email:sendForJob - Send emails for all documents in a job
 * - email:sendSingle - Send email for a single document
 * - email:getJobEmailStatus - Get email sending status for a job
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { sendToRenderer } from '../window';
import { loggers } from '../../../shared/utils/logger';
import { parseJson } from '../../../shared/utils/sqlite-json';
import nodemailer from 'nodemailer';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';

const logger = loggers.ipc;

// Types for IPC data
interface SendEmailsForJobRequest {
  jobId: string;
  emailColumnName: string;
  subject: string;
  body: string;
  attachDocument: boolean;
}

interface SendSingleEmailRequest {
  documentId: string;
  emailAddress: string;
  subject: string;
  body: string;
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

/**
 * Validate email address format
 */
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Convert markdown-lite text to HTML
 * Supports: **bold**, *italic*, __underline__, [link](url), - list items, newlines
 */
function textToHtml(text: string): string {
  let html = text
    // Escape HTML entities first
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // Bold: **text**
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    // Italic: *text* (but not inside bold markers)
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
    // Underline: __text__
    .replace(/__([^_]+)__/g, '<u>$1</u>')
    // Links: [text](url)
    .replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2" style="color: #2563eb; text-decoration: underline;">$1</a>'
    )
    // Line breaks
    .replace(/\n/g, '<br>\n');

  // Process list items: lines starting with "- "
  const lines = html.split('<br>\n');
  let inList = false;
  const processedLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('- ')) {
      if (!inList) {
        processedLines.push('<ul style="margin: 0.5em 0; padding-left: 1.5em;">');
        inList = true;
      }
      processedLines.push(`<li>${line.substring(2)}</li>`);
    } else {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      processedLines.push(line);
    }
  }

  if (inList) {
    processedLines.push('</ul>');
  }

  return processedLines.join('<br>\n');
}

/**
 * Register email sending IPC handlers
 */
export function registerEmailSendingHandlers(): void {
  logger.info('Registering email sending handlers...');

  /**
   * email:sendForJob - Send emails for all documents in a job
   */
  ipcMain.handle('email:sendForJob', async (_event, data: SendEmailsForJobRequest) => {
    try {
      const { jobId, emailColumnName, subject, body, attachDocument } = data;

      // Validate inputs
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }
      if (!emailColumnName) {
        return ipcError(new Error('Email column name is required'));
      }
      if (!subject || !body) {
        return ipcError(new Error('Email subject and body are required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Get active SMTP settings
      const smtpSettings = await prisma.smtpSettings.findFirst({
        where: { isActive: true },
      });

      if (!smtpSettings) {
        return ipcError(new Error('SMTP not configured. Please configure SMTP settings first.'));
      }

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

      // Track results
      let emailsSent = 0;
      let emailsFailed = 0;
      const errors: Array<{ rowIndex: number; email: string; error: string }> = [];
      const total = job.documents.length;

      // Process each document
      for (let i = 0; i < job.documents.length; i++) {
        const doc = job.documents[i];
        const rowData = parseJson<Record<string, unknown>>(doc.rowData as string, {});
        const emailAddress = String(rowData[emailColumnName] ?? '').trim();

        // Send progress update
        sendToRenderer('email:progress', {
          jobId,
          current: i + 1,
          total,
          emailsSent,
          emailsFailed,
        });

        // Validate email
        if (!emailAddress || !isValidEmail(emailAddress)) {
          emailsFailed++;
          const errorMsg = 'Invalid or missing email address';
          errors.push({
            rowIndex: doc.rowIndex,
            email: emailAddress || '(empty)',
            error: errorMsg,
          });
          // Record failed attempt in NotificationLog
          await prisma.notificationLog.create({
            data: {
              jobId,
              rowIndex: doc.rowIndex,
              channelType: 'EMAIL',
              recipient: emailAddress || '(empty)',
              status: 'FAILED',
              errorMessage: errorMsg,
            },
          });
          continue;
        }

        try {
          // Apply placeholders to subject and body
          const finalSubject = applyPlaceholders(subject, rowData, mappingConfig);
          const finalBody = applyPlaceholders(body, rowData, mappingConfig);

          // Build email options (convert body to HTML with line breaks)
          const mailOptions: nodemailer.SendMailOptions = {
            from: smtpSettings.fromName
              ? `"${smtpSettings.fromName}" <${smtpSettings.fromEmail}>`
              : smtpSettings.fromEmail,
            to: emailAddress,
            subject: finalSubject,
            html: textToHtml(finalBody),
          };

          // Attach document if requested
          if (attachDocument && doc.filePath) {
            let attachmentPath = doc.filePath;

            // Handle local file paths
            if (!attachmentPath.startsWith('http') && existsSync(attachmentPath)) {
              const fileBuffer = await readFile(attachmentPath);
              mailOptions.attachments = [
                {
                  filename: doc.fileName,
                  content: fileBuffer,
                },
              ];
            }
          }

          // Send email
          await transporter.sendMail(mailOptions);
          emailsSent++;

          // Record successful send in NotificationLog
          await prisma.notificationLog.create({
            data: {
              jobId,
              rowIndex: doc.rowIndex,
              channelType: 'EMAIL',
              recipient: emailAddress,
              status: 'SENT',
            },
          });

          logger.debug('Email sent', { rowIndex: doc.rowIndex, to: emailAddress });
        } catch (error) {
          emailsFailed++;
          const errorMessage = error instanceof Error ? error.message : 'Failed to send email';
          errors.push({
            rowIndex: doc.rowIndex,
            email: emailAddress,
            error: errorMessage,
          });
          // Record failed send in NotificationLog
          await prisma.notificationLog.create({
            data: {
              jobId,
              rowIndex: doc.rowIndex,
              channelType: 'EMAIL',
              recipient: emailAddress,
              status: 'FAILED',
              errorMessage,
            },
          });
          logger.error('Failed to send email', { rowIndex: doc.rowIndex, error: errorMessage });
        }
      }

      // Update job with email counts
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          emailColumnName,
          emailsSent,
          emailsFailed,
        },
      });

      // Send final progress
      sendToRenderer('email:complete', {
        jobId,
        total,
        emailsSent,
        emailsFailed,
        errors,
      });

      return ipcSuccess({
        total,
        sent: emailsSent,
        failed: emailsFailed,
        errors,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * email:sendSingle - Send email for a single document
   */
  ipcMain.handle('email:sendSingle', async (_event, data: SendSingleEmailRequest) => {
    try {
      const { documentId, emailAddress, subject, body, attachDocument } = data;

      // Validate inputs
      if (!documentId) {
        return ipcError(new Error('Document ID is required'));
      }
      if (!emailAddress || !isValidEmail(emailAddress)) {
        return ipcError(new Error('Valid email address is required'));
      }
      if (!subject || !body) {
        return ipcError(new Error('Email subject and body are required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Get active SMTP settings
      const smtpSettings = await prisma.smtpSettings.findFirst({
        where: { isActive: true },
      });

      if (!smtpSettings) {
        return ipcError(new Error('SMTP not configured'));
      }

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

      // Create transporter
      const transporter = nodemailer.createTransport({
        host: smtpSettings.host,
        port: smtpSettings.port,
        secure: smtpSettings.secure,
        auth: {
          user: smtpSettings.username,
          pass: smtpSettings.password,
        },
      });

      // Apply placeholders
      const finalSubject = applyPlaceholders(subject, rowData, mappingConfig);
      const finalBody = applyPlaceholders(body, rowData, mappingConfig);

      // Build email options
      const mailOptions: nodemailer.SendMailOptions = {
        from: smtpSettings.fromName
          ? `"${smtpSettings.fromName}" <${smtpSettings.fromEmail}>`
          : smtpSettings.fromEmail,
        to: emailAddress,
        subject: finalSubject,
        html: textToHtml(finalBody),
      };

      // Attach document if requested
      if (attachDocument && document.filePath) {
        if (!document.filePath.startsWith('http') && existsSync(document.filePath)) {
          const fileBuffer = await readFile(document.filePath);
          mailOptions.attachments = [
            {
              filename: document.fileName,
              content: fileBuffer,
            },
          ];
        }
      }

      // Send email
      await transporter.sendMail(mailOptions);

      // Record successful send in NotificationLog
      await prisma.notificationLog.create({
        data: {
          jobId: document.jobId,
          rowIndex: document.rowIndex,
          channelType: 'EMAIL',
          recipient: emailAddress,
          status: 'SENT',
        },
      });

      logger.debug('Single email sent', { documentId, to: emailAddress });

      return ipcSuccess({
        success: true,
        message: 'Email sent successfully',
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
              channelType: 'EMAIL',
              recipient: data.emailAddress || '(unknown)',
              status: 'FAILED',
              errorMessage: error instanceof Error ? error.message : 'Failed to send email',
            },
          });
        }
      }

      return ipcError(error);
    }
  });

  /**
   * email:getJobEmailStatus - Get email sending status for a job
   */
  ipcMain.handle('email:getJobEmailStatus', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const job = await prisma.generationJob.findUnique({
        where: { id: jobId },
        select: {
          id: true,
          emailColumnName: true,
          emailsSent: true,
          emailsFailed: true,
          mapping: {
            select: {
              emailColumn: true,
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
      const emailsPending = totalDocuments - job.emailsSent - job.emailsFailed;

      // Use job.emailColumnName (from previous send) or mapping.emailColumn (from mapping step)
      const emailColumnName = job.emailColumnName || job.mapping?.emailColumn || null;

      return ipcSuccess({
        jobId: job.id,
        emailColumnName,
        totalDocuments,
        emailsSent: job.emailsSent,
        emailsFailed: job.emailsFailed,
        emailsPending: emailsPending > 0 ? emailsPending : 0,
        hasEmailColumn: !!emailColumnName,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * email:getJobHistory - Get email sending history for a job from NotificationLog
   */
  ipcMain.handle('email:getJobHistory', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Get all notification logs for this job (EMAIL channel only)
      const logs = await prisma.notificationLog.findMany({
        where: {
          jobId,
          channelType: 'EMAIL',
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

  logger.info('Email sending handlers registered');
}
