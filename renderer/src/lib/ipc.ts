/**
 * Type-safe IPC Client Wrapper
 * Single point of access to window.electronAPI
 *
 * All renderer IPC communication MUST go through this module.
 * Direct access to window.electronAPI is prohibited elsewhere.
 */

// ============================================================================
// IPC Response Types
// ============================================================================

/**
 * Structured response from all IPC handlers
 */
interface IpcResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Generation progress event data
 */
interface GenerationProgressData {
  jobId: string;
  progress: number;
  status: string;
  processedRows?: number;
  totalRows?: number;
}

/**
 * Email progress event data
 */
interface EmailProgressData {
  jobId: string;
  current: number;
  total: number;
  emailsSent: number;
  emailsFailed: number;
}

/**
 * Email complete event data
 */
interface EmailCompleteData {
  jobId: string;
  total: number;
  emailsSent: number;
  emailsFailed: number;
  errors: Array<{ rowIndex: number; email: string; error: string }>;
}

/**
 * WhatsApp QR code event data
 */
interface WhatsAppQRData {
  qrCode: string;
}

/**
 * WhatsApp connected event data
 */
interface WhatsAppConnectedData {
  phoneNumber: string | null;
}

/**
 * WhatsApp disconnected event data
 */
interface WhatsAppDisconnectedData {
  reason: string;
}

/**
 * WhatsApp progress event data
 */
interface WhatsAppProgressData {
  jobId: string;
  current: number;
  total: number;
  whatsappSent: number;
  whatsappFailed: number;
}

/**
 * WhatsApp complete event data
 */
interface WhatsAppCompleteData {
  jobId: string;
  total: number;
  whatsappSent: number;
  whatsappFailed: number;
  errors: Array<{ rowIndex: number; phone: string; error: string }>;
}

// ============================================================================
// Runtime Guard
// ============================================================================

/**
 * Get Electron API with runtime validation
 * @throws Error if not running in Electron context
 */
function getElectronAPI() {
  if (typeof window === 'undefined' || !window.electronAPI) {
    throw new Error('Electron API not available. Are you running in Electron?');
  }
  return window.electronAPI;
}

// ============================================================================
// Response Helper
// ============================================================================

/**
 * Unwrap IPC response, throwing on failure
 * Provides consistent error handling across all IPC calls
 */
async function unwrap<T>(promise: Promise<IpcResponse<unknown>>): Promise<T> {
  const response = await promise;
  if (!response.success) {
    throw new Error(response.error || 'Unknown IPC error');
  }
  return response.data as T;
}

// ============================================================================
// IPC Client Export
// ============================================================================

/**
 * Type-safe IPC client for renderer → main process communication
 *
 * Usage:
 *   import { ipc } from '@/lib/ipc';
 *   const templates = await ipc.templates.list();
 */
export const ipc = {
  // ---------------------------------------------------------------------------
  // Templates (6 methods)
  // ---------------------------------------------------------------------------
  templates: {
    /** List all templates with stats */
    list: <T = unknown>() => unwrap<T>(getElectronAPI().templates.list()),

    /** Get template by ID with details */
    get: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().templates.get(id)),

    /** Upload new template (FormData converted to plain object) */
    upload: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().templates.upload(data)),

    /** Update template metadata */
    update: <T = unknown>(id: string, data: unknown) =>
      unwrap<T>(getElectronAPI().templates.update(id, data)),

    /** Delete template */
    delete: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().templates.delete(id)),

    /** Preview template as PDF (converts DOCX on-the-fly) */
    previewTemplate: <T = unknown>(id: string) =>
      unwrap<T>(getElectronAPI().templates.previewTemplate(id)),
  },

  // ---------------------------------------------------------------------------
  // Excel Files (4 methods)
  // ---------------------------------------------------------------------------
  excel: {
    /** List all Excel files */
    list: <T = unknown>() => unwrap<T>(getElectronAPI().excel.list()),

    /** Get Excel file by ID with preview */
    get: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().excel.get(id)),

    /** Upload and parse Excel file */
    parse: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().excel.parse(data)),

    /** Delete Excel file */
    delete: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().excel.delete(id)),
  },

  // ---------------------------------------------------------------------------
  // Mappings (5 methods)
  // ---------------------------------------------------------------------------
  mappings: {
    /** List all mappings, optionally filtered by templateId */
    list: <T = unknown>(templateId?: string) =>
      unwrap<T>(getElectronAPI().mappings.list(templateId)),

    /** Get mapping by ID */
    get: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().mappings.get(id)),

    /** Create new mapping */
    create: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().mappings.create(data)),

    /** Update mapping */
    update: <T = unknown>(id: string, data: unknown) =>
      unwrap<T>(getElectronAPI().mappings.update(id, data)),

    /** Delete mapping */
    delete: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().mappings.delete(id)),
  },

  // ---------------------------------------------------------------------------
  // Generation (6 methods)
  // ---------------------------------------------------------------------------
  generation: {
    /** Start document generation job */
    start: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().generation.start(data)),

    /** Get job status with details */
    status: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().generation.status(jobId)),

    /** Get real-time job progress */
    progress: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().generation.progress(jobId)),

    /** Cancel running job */
    cancel: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().generation.cancel(jobId)),

    /** Pause running job */
    pause: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().generation.pause(jobId)),

    /** Resume paused job */
    resume: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().generation.resume(jobId)),

    /** Download all documents as ZIP */
    download: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().generation.download(jobId)),

    /** Download individual document */
    downloadDocument: <T = unknown>(jobId: string, documentId: string) =>
      unwrap<T>(getElectronAPI().generation.downloadDocument(jobId, documentId)),
  },

  // ---------------------------------------------------------------------------
  // Jobs (3 methods)
  // ---------------------------------------------------------------------------
  jobs: {
    /** List all jobs with pagination, filtering, and sorting */
    list: <T = unknown>(options?: unknown) => unwrap<T>(getElectronAPI().jobs.list(options)),

    /** Get job by ID */
    get: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().jobs.get(jobId)),

    /** Delete job by ID */
    delete: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().jobs.delete(jobId)),
  },

  // ---------------------------------------------------------------------------
  // Storage (2 methods)
  // ---------------------------------------------------------------------------
  storage: {
    /** Download file from storage */
    download: <T = unknown>(options: unknown) =>
      unwrap<T>(getElectronAPI().storage.download(options)),

    /** Clean up old files and jobs */
    cleanup: <T = unknown>(options?: unknown) =>
      unwrap<T>(getElectronAPI().storage.cleanup(options)),
  },

  // ---------------------------------------------------------------------------
  // Dialogs (2 methods)
  // ---------------------------------------------------------------------------
  dialogs: {
    /** Show open file/folder dialog */
    open: <T = unknown>(options?: unknown) => unwrap<T>(getElectronAPI().dialogs.open(options)),

    /** Show save file dialog */
    save: <T = unknown>(options?: unknown) => unwrap<T>(getElectronAPI().dialogs.save(options)),
  },

  // ---------------------------------------------------------------------------
  // System (2 methods)
  // ---------------------------------------------------------------------------
  system: {
    /** Get active PDF converter info */
    getConverterInfo: <T = unknown>() => unwrap<T>(getElectronAPI().system.getConverterInfo()),

    /** Get all available PDF converters */
    getAvailableConverters: <T = unknown>() => unwrap<T>(getElectronAPI().system.getAvailableConverters()),
  },

  // ---------------------------------------------------------------------------
  // SMTP Settings (6 methods)
  // ---------------------------------------------------------------------------
  smtp: {
    /** Save SMTP settings (create or update) */
    save: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().smtp.save(data)),

    /** Get active SMTP settings */
    get: <T = unknown>() => unwrap<T>(getElectronAPI().smtp.get()),

    /** List all SMTP configurations */
    list: <T = unknown>() => unwrap<T>(getElectronAPI().smtp.list()),

    /** Delete SMTP settings */
    delete: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().smtp.delete(id)),

    /** Test SMTP connection */
    test: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().smtp.test(id)),

    /** Set SMTP config as active */
    setActive: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().smtp.setActive(id)),
  },

  // ---------------------------------------------------------------------------
  // Email Templates (7 methods)
  // ---------------------------------------------------------------------------
  emailTemplates: {
    /** List all email templates */
    list: <T = unknown>() => unwrap<T>(getElectronAPI().emailTemplates.list()),

    /** Get email template by ID */
    get: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().emailTemplates.get(id)),

    /** Get default email template */
    getDefault: <T = unknown>() => unwrap<T>(getElectronAPI().emailTemplates.getDefault()),

    /** Create email template */
    create: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().emailTemplates.create(data)),

    /** Update email template */
    update: <T = unknown>(id: string, data: unknown) =>
      unwrap<T>(getElectronAPI().emailTemplates.update(id, data)),

    /** Delete email template */
    delete: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().emailTemplates.delete(id)),

    /** Set template as default */
    setDefault: <T = unknown>(id: string) => unwrap<T>(getElectronAPI().emailTemplates.setDefault(id)),
  },

  // ---------------------------------------------------------------------------
  // Email Sending (4 methods)
  // ---------------------------------------------------------------------------
  emailSending: {
    /** Send emails for all documents in a job */
    sendForJob: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().emailSending.sendForJob(data)),

    /** Send email for a single document */
    sendSingle: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().emailSending.sendSingle(data)),

    /** Get email sending status for a job */
    getJobEmailStatus: <T = unknown>(jobId: string) =>
      unwrap<T>(getElectronAPI().emailSending.getJobEmailStatus(jobId)),

    /** Get email sending history for a job from NotificationLog */
    getJobHistory: <T = unknown>(jobId: string) =>
      unwrap<T>(getElectronAPI().emailSending.getJobHistory(jobId)),
  },

  // ---------------------------------------------------------------------------
  // WhatsApp Settings (5 methods)
  // ---------------------------------------------------------------------------
  whatsapp: {
    /** Get WhatsApp connection status */
    getStatus: <T = unknown>() => unwrap<T>(getElectronAPI().whatsapp.getStatus()),

    /** Start WhatsApp authentication (triggers QR code) */
    startAuth: <T = unknown>() => unwrap<T>(getElectronAPI().whatsapp.startAuth()),

    /** Disconnect WhatsApp and clear session */
    disconnect: <T = unknown>() => unwrap<T>(getElectronAPI().whatsapp.disconnect()),

    /** Send test WhatsApp message */
    testSend: <T = unknown>(phone: string) => unwrap<T>(getElectronAPI().whatsapp.testSend(phone)),

    /** Check if phone number exists on WhatsApp */
    checkNumber: <T = unknown>(phone: string) => unwrap<T>(getElectronAPI().whatsapp.checkNumber(phone)),
  },

  // ---------------------------------------------------------------------------
  // WhatsApp Sending (4 methods)
  // ---------------------------------------------------------------------------
  whatsappSending: {
    /** Send WhatsApp messages for all documents in a job */
    sendForJob: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().whatsappSending.sendForJob(data)),

    /** Send WhatsApp message for a single document */
    sendSingle: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().whatsappSending.sendSingle(data)),

    /** Get WhatsApp sending status for a job */
    getJobStatus: <T = unknown>(jobId: string) =>
      unwrap<T>(getElectronAPI().whatsappSending.getJobStatus(jobId)),

    /** Get WhatsApp sending history for a job from NotificationLog */
    getJobHistory: <T = unknown>(jobId: string) =>
      unwrap<T>(getElectronAPI().whatsappSending.getJobHistory(jobId)),
  },

  // ---------------------------------------------------------------------------
  // Storage Settings (6 methods)
  // ---------------------------------------------------------------------------
  storageSettings: {
    /** Get current storage settings */
    get: <T = unknown>() => unwrap<T>(getElectronAPI().storageSettings.get()),

    /** Save storage path settings */
    save: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().storageSettings.save(data)),

    /** Open native folder picker dialog */
    browse: <T = unknown>(options?: unknown) => unwrap<T>(getElectronAPI().storageSettings.browse(options)),

    /** Validate a storage path */
    validate: <T = unknown>(data: unknown) => unwrap<T>(getElectronAPI().storageSettings.validate(data)),

    /** Get storage statistics */
    stats: <T = unknown>() => unwrap<T>(getElectronAPI().storageSettings.stats()),

    /** Reset to default paths */
    reset: <T = unknown>() => unwrap<T>(getElectronAPI().storageSettings.reset()),
  },

  // ---------------------------------------------------------------------------
  // Event Subscriptions (main → renderer)
  // ---------------------------------------------------------------------------
  events: {
    /**
     * Subscribe to generation progress events
     * @returns Cleanup function to remove listener
     */
    onGenerationProgress: (callback: (data: GenerationProgressData) => void): (() => void) => {
      return getElectronAPI().events.onGenerationProgress(callback);
    },

    /**
     * Subscribe to email sending progress events
     * @returns Cleanup function to remove listener
     */
    onEmailProgress: (callback: (data: EmailProgressData) => void): (() => void) => {
      return getElectronAPI().events.onEmailProgress(callback);
    },

    /**
     * Subscribe to email sending complete events
     * @returns Cleanup function to remove listener
     */
    onEmailComplete: (callback: (data: EmailCompleteData) => void): (() => void) => {
      return getElectronAPI().events.onEmailComplete(callback);
    },

    /**
     * Subscribe to WhatsApp QR code events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppQR: (callback: (data: WhatsAppQRData) => void): (() => void) => {
      return getElectronAPI().events.onWhatsAppQR(callback);
    },

    /**
     * Subscribe to WhatsApp connected events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppConnected: (callback: (data: WhatsAppConnectedData) => void): (() => void) => {
      return getElectronAPI().events.onWhatsAppConnected(callback);
    },

    /**
     * Subscribe to WhatsApp disconnected events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppDisconnected: (callback: (data: WhatsAppDisconnectedData) => void): (() => void) => {
      return getElectronAPI().events.onWhatsAppDisconnected(callback);
    },

    /**
     * Subscribe to WhatsApp sending progress events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppProgress: (callback: (data: WhatsAppProgressData) => void): (() => void) => {
      return getElectronAPI().events.onWhatsAppProgress(callback);
    },

    /**
     * Subscribe to WhatsApp sending complete events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppComplete: (callback: (data: WhatsAppCompleteData) => void): (() => void) => {
      return getElectronAPI().events.onWhatsAppComplete(callback);
    },
  },
};

// ============================================================================
// Utility Functions for File Handling
// ============================================================================

/**
 * Convert File to transferable format for IPC
 * Files cannot be sent directly over IPC, must convert to ArrayBuffer + metadata
 */
export async function fileToIpcData(file: File): Promise<{
  buffer: ArrayBuffer;
  name: string;
  type: string;
  size: number;
}> {
  const buffer = await file.arrayBuffer();
  return {
    buffer,
    name: file.name,
    type: file.type,
    size: file.size,
  };
}

/**
 * Convert IPC buffer response to downloadable Blob
 * Used for document downloads where IPC returns { buffer, fileName, contentType }
 */
export function ipcBufferToBlob(
  data: { buffer: ArrayBuffer | number[]; contentType: string }
): Blob {
  // Handle both ArrayBuffer and serialized number array
  const arrayBuffer = Array.isArray(data.buffer)
    ? new Uint8Array(data.buffer).buffer
    : data.buffer;
  return new Blob([arrayBuffer], { type: data.contentType });
}

/**
 * Trigger file download from Blob
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
