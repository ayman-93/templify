/**
 * IPC Registration Hub
 * Centralized registration of all IPC handlers
 *
 * Phase 2.4: Replace Next.js API Routes with Electron IPC
 */
import { registerTemplateHandlers } from './templates.handler';
import { registerExcelHandlers } from './excel.handler';
import { registerMappingHandlers } from './mappings.handler';
import { registerGenerationHandlers } from './generation.handler';
import { registerJobHandlers } from './jobs.handler';
import { registerStorageHandlers } from './storage.handler';
import { registerDialogHandlers } from './dialogs.handler';
import { registerNotificationHandlers } from './notifications.handler';
import { registerSystemHandlers } from './system.handler';
import { registerSmtpSettingsHandlers } from './smtp-settings.handler';
import { registerEmailTemplateHandlers } from './email-templates.handler';
import { registerEmailSendingHandlers } from './email-sending.handler';
import { registerWhatsAppSettingsHandlers } from './whatsapp-settings.handler';
import { registerWhatsAppSendingHandlers } from './whatsapp-sending.handler';
import { registerStorageSettingsHandlers } from './storage-settings.handler';
import { loggers } from '../../../shared/utils/logger';

const logger = loggers.ipc;

/**
 * Register all IPC handlers
 * Called from main process on app ready
 */
export function registerAllIpcHandlers(): void {
  logger.info('Registering all handlers...');

  // Domain handlers
  registerTemplateHandlers();
  registerExcelHandlers();
  registerMappingHandlers();
  registerGenerationHandlers();
  registerJobHandlers();
  registerStorageHandlers();

  // System handlers
  registerDialogHandlers();
  registerNotificationHandlers();
  registerSystemHandlers();

  // Email feature handlers
  registerSmtpSettingsHandlers();
  registerEmailTemplateHandlers();
  registerEmailSendingHandlers();

  // WhatsApp feature handlers
  registerWhatsAppSettingsHandlers();
  registerWhatsAppSendingHandlers();

  // Storage settings handler
  registerStorageSettingsHandlers();

  logger.info('All handlers registered successfully');
}

/**
 * IPC Response structure
 * All handlers return this structure for consistency
 */
export interface IpcResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Create success response
 */
export function ipcSuccess<T>(data: T): IpcResponse<T> {
  return { success: true, data };
}

/**
 * Create error response
 * Ensures user-safe error messages (no stack traces, no internal paths)
 */
export function ipcError(error: unknown): IpcResponse {
  const message = error instanceof Error
    ? sanitizeErrorMessage(error.message)
    : 'An unexpected error occurred';

  logger.error('Handler error', { error: error instanceof Error ? error.message : String(error) });

  return { success: false, error: message };
}

/**
 * Sanitize error message for user display
 * Removes internal paths and sensitive information
 */
function sanitizeErrorMessage(message: string): string {
  // Remove absolute file paths
  let sanitized = message.replace(/[A-Za-z]:\\[^\s:]+/g, '[path]');
  sanitized = sanitized.replace(/\/[^\s:]+/g, '[path]');

  // Remove stack trace if present
  const stackIndex = sanitized.indexOf('\n    at ');
  if (stackIndex > -1) {
    sanitized = sanitized.substring(0, stackIndex);
  }

  return sanitized;
}
