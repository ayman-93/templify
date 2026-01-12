/**
 * Preload Script
 * Exposes safe API to renderer via contextBridge
 *
 * Security: This is the ONLY bridge between renderer and main process.
 * - No direct ipcRenderer exposure
 * - No Node.js globals
 * - No filesystem access
 */
import { contextBridge, ipcRenderer } from 'electron';

// ============================================================================
// IPC Response Type
// ============================================================================

/**
 * Structured response from all IPC handlers
 */
interface IpcResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// ============================================================================
// Progress Event Data Types
// ============================================================================

interface GenerationProgressData {
  jobId: string;
  progress: number;
  status: string;
  processedRows?: number;
  totalRows?: number;
}

interface EmailProgressData {
  jobId: string;
  current: number;
  total: number;
  emailsSent: number;
  emailsFailed: number;
}

interface EmailCompleteData {
  jobId: string;
  total: number;
  emailsSent: number;
  emailsFailed: number;
  errors: Array<{ rowIndex: number; email: string; error: string }>;
}

interface WhatsAppQRData {
  qrCode: string;
}

interface WhatsAppConnectedData {
  phoneNumber: string | null;
}

interface WhatsAppDisconnectedData {
  reason: string;
}

interface WhatsAppProgressData {
  jobId: string;
  current: number;
  total: number;
  whatsappSent: number;
  whatsappFailed: number;
}

interface WhatsAppCompleteData {
  jobId: string;
  total: number;
  whatsappSent: number;
  whatsappFailed: number;
  errors: Array<{ rowIndex: number; phone: string; error: string }>;
}

// ============================================================================
// Electron API Definition
// ============================================================================

/**
 * API exposed to renderer process
 * All IPC communication goes through this bridge
 *
 * Total: 27 IPC channels + event subscriptions
 */
const electronAPI = {
  // -------------------------------------------------------------------------
  // Platform & App Info
  // -------------------------------------------------------------------------
  platform: process.platform,
  getVersion: (): Promise<IpcResponse<string>> => ipcRenderer.invoke('app:version'),

  // -------------------------------------------------------------------------
  // Templates (6 channels)
  // -------------------------------------------------------------------------
  templates: {
    /** List all templates with stats */
    list: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('templates:list'),

    /** Get template by ID with details */
    get: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('templates:get', id),

    /** Upload new template */
    upload: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('templates:upload', data),

    /** Update template metadata */
    update: (id: string, data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('templates:update', id, data),

    /** Delete template */
    delete: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('templates:delete', id),

    /** Preview template as PDF (converts DOCX on-the-fly) */
    previewTemplate: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('templates:previewTemplate', id),
  },

  // -------------------------------------------------------------------------
  // Excel Files (4 channels)
  // -------------------------------------------------------------------------
  excel: {
    /** List all Excel files */
    list: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('excel:list'),

    /** Get Excel file by ID with preview */
    get: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('excel:get', id),

    /** Upload and parse Excel file */
    parse: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('excel:parse', data),

    /** Delete Excel file */
    delete: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('excel:delete', id),
  },

  // -------------------------------------------------------------------------
  // Mappings (5 channels)
  // -------------------------------------------------------------------------
  mappings: {
    /** List all mappings, optionally filtered by templateId */
    list: (templateId?: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('mappings:list', templateId),

    /** Get mapping by ID */
    get: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('mappings:get', id),

    /** Create new mapping */
    create: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('mappings:create', data),

    /** Update mapping */
    update: (id: string, data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('mappings:update', id, data),

    /** Delete mapping */
    delete: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('mappings:delete', id),
  },

  // -------------------------------------------------------------------------
  // Generation (6 channels)
  // -------------------------------------------------------------------------
  generation: {
    /** Start document generation job */
    start: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:start', data),

    /** Get job status with details */
    status: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:status', jobId),

    /** Get real-time job progress */
    progress: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:progress', jobId),

    /** Cancel running job */
    cancel: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:cancel', jobId),

    /** Pause running job */
    pause: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:pause', jobId),

    /** Resume paused job */
    resume: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:resume', jobId),

    /** Download all documents as ZIP */
    download: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:download', jobId),

    /** Download individual document */
    downloadDocument: (jobId: string, documentId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:downloadDocument', jobId, documentId),
  },

  // -------------------------------------------------------------------------
  // Jobs (3 channels)
  // -------------------------------------------------------------------------
  jobs: {
    /** List all jobs with pagination, filtering, and sorting */
    list: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('jobs:list', options),

    /** Get job by ID */
    get: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('jobs:get', jobId),

    /** Delete job by ID */
    delete: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('jobs:delete', jobId),
  },

  // -------------------------------------------------------------------------
  // Storage (2 channels)
  // -------------------------------------------------------------------------
  storage: {
    /** Download file from storage */
    download: (options: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('storage:download', options),

    /** Clean up old files and jobs */
    cleanup: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('storage:cleanup', options),
  },

  // -------------------------------------------------------------------------
  // Dialogs (2 channels)
  // -------------------------------------------------------------------------
  dialogs: {
    /** Show open file/folder dialog */
    open: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('dialog:open', options),

    /** Show save file dialog */
    save: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('dialog:save', options),
  },

  // -------------------------------------------------------------------------
  // Notifications (7 channels)
  // -------------------------------------------------------------------------
  notifications: {
    /** Send notification (queues if offline) */
    send: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('notifications:send', data),

    /** List queued notifications */
    getQueue: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('notifications:queue', options),

    /** Process pending notifications */
    processQueue: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('notifications:processQueue', options),

    /** Get queue statistics */
    getStats: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('notifications:getStats'),

    /** Test channel connectivity */
    testConnection: (channelType: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('notifications:testConnection', channelType),

    /** Clear old/failed notifications */
    clearQueue: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('notifications:clearQueue', options),

    /** Get available (configured) channels */
    getAvailableChannels: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('notifications:getAvailableChannels'),
  },

  // -------------------------------------------------------------------------
  // System (2 channels)
  // -------------------------------------------------------------------------
  system: {
    /** Get active PDF converter info */
    getConverterInfo: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('system:getConverterInfo'),

    /** Get all available PDF converters */
    getAvailableConverters: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('system:getAvailableConverters'),
  },

  // -------------------------------------------------------------------------
  // SMTP Settings (6 channels)
  // -------------------------------------------------------------------------
  smtp: {
    /** Save SMTP settings (create or update) */
    save: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('smtp:save', data),

    /** Get active SMTP settings */
    get: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('smtp:get'),

    /** List all SMTP configurations */
    list: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('smtp:list'),

    /** Delete SMTP settings */
    delete: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('smtp:delete', id),

    /** Test SMTP connection */
    test: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('smtp:test', id),

    /** Set SMTP config as active */
    setActive: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('smtp:setActive', id),
  },

  // -------------------------------------------------------------------------
  // Email Templates (6 channels)
  // -------------------------------------------------------------------------
  emailTemplates: {
    /** List all email templates */
    list: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('emailTemplates:list'),

    /** Get email template by ID */
    get: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('emailTemplates:get', id),

    /** Get default email template */
    getDefault: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('emailTemplates:getDefault'),

    /** Create email template */
    create: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('emailTemplates:create', data),

    /** Update email template */
    update: (id: string, data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('emailTemplates:update', id, data),

    /** Delete email template */
    delete: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('emailTemplates:delete', id),

    /** Set template as default */
    setDefault: (id: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('emailTemplates:setDefault', id),
  },

  // -------------------------------------------------------------------------
  // Email Sending (4 channels)
  // -------------------------------------------------------------------------
  emailSending: {
    /** Send emails for all documents in a job */
    sendForJob: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('email:sendForJob', data),

    /** Send email for a single document */
    sendSingle: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('email:sendSingle', data),

    /** Get email sending status for a job */
    getJobEmailStatus: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('email:getJobEmailStatus', jobId),

    /** Get email sending history for a job */
    getJobHistory: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('email:getJobHistory', jobId),
  },

  // -------------------------------------------------------------------------
  // WhatsApp Settings (5 channels)
  // -------------------------------------------------------------------------
  whatsapp: {
    /** Get WhatsApp connection status */
    getStatus: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:getStatus'),

    /** Start WhatsApp authentication (triggers QR code) */
    startAuth: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:startAuth'),

    /** Disconnect WhatsApp and clear session */
    disconnect: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:disconnect'),

    /** Send test WhatsApp message */
    testSend: (phone: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:testSend', phone),

    /** Check if phone number exists on WhatsApp */
    checkNumber: (phone: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:checkNumber', phone),
  },

  // -------------------------------------------------------------------------
  // WhatsApp Sending (4 channels)
  // -------------------------------------------------------------------------
  whatsappSending: {
    /** Send WhatsApp messages for all documents in a job */
    sendForJob: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:sendForJob', data),

    /** Send WhatsApp message for a single document */
    sendSingle: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:sendSingle', data),

    /** Get WhatsApp sending status for a job */
    getJobStatus: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:getJobStatus', jobId),

    /** Get WhatsApp sending history for a job */
    getJobHistory: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('whatsapp:getJobHistory', jobId),
  },

  // -------------------------------------------------------------------------
  // Storage Settings (6 channels)
  // -------------------------------------------------------------------------
  storageSettings: {
    /** Get current storage settings */
    get: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('storageSettings:get'),

    /** Save storage path settings */
    save: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('storageSettings:save', data),

    /** Open native folder picker dialog */
    browse: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('storageSettings:browse', options),

    /** Validate a storage path */
    validate: (data: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('storageSettings:validate', data),

    /** Get storage statistics */
    stats: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('storageSettings:stats'),

    /** Reset to default paths */
    reset: (): Promise<IpcResponse> =>
      ipcRenderer.invoke('storageSettings:reset'),
  },

  // -------------------------------------------------------------------------
  // Event Subscriptions (main → renderer)
  // -------------------------------------------------------------------------
  events: {
    /**
     * Subscribe to generation progress events
     * @returns Cleanup function to remove listener
     */
    onGenerationProgress: (callback: (data: GenerationProgressData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: GenerationProgressData) => {
        callback(data);
      };
      ipcRenderer.on('generation:progress', listener);

      // Return cleanup function to prevent memory leaks
      return () => {
        ipcRenderer.removeListener('generation:progress', listener);
      };
    },

    /**
     * Subscribe to email sending progress events
     * @returns Cleanup function to remove listener
     */
    onEmailProgress: (callback: (data: EmailProgressData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: EmailProgressData) => {
        callback(data);
      };
      ipcRenderer.on('email:progress', listener);

      return () => {
        ipcRenderer.removeListener('email:progress', listener);
      };
    },

    /**
     * Subscribe to email sending complete events
     * @returns Cleanup function to remove listener
     */
    onEmailComplete: (callback: (data: EmailCompleteData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: EmailCompleteData) => {
        callback(data);
      };
      ipcRenderer.on('email:complete', listener);

      return () => {
        ipcRenderer.removeListener('email:complete', listener);
      };
    },

    /**
     * Subscribe to WhatsApp QR code events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppQR: (callback: (data: WhatsAppQRData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: WhatsAppQRData) => {
        callback(data);
      };
      ipcRenderer.on('whatsapp:qr', listener);

      return () => {
        ipcRenderer.removeListener('whatsapp:qr', listener);
      };
    },

    /**
     * Subscribe to WhatsApp connected events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppConnected: (callback: (data: WhatsAppConnectedData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: WhatsAppConnectedData) => {
        callback(data);
      };
      ipcRenderer.on('whatsapp:connected', listener);

      return () => {
        ipcRenderer.removeListener('whatsapp:connected', listener);
      };
    },

    /**
     * Subscribe to WhatsApp disconnected events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppDisconnected: (callback: (data: WhatsAppDisconnectedData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: WhatsAppDisconnectedData) => {
        callback(data);
      };
      ipcRenderer.on('whatsapp:disconnected', listener);

      return () => {
        ipcRenderer.removeListener('whatsapp:disconnected', listener);
      };
    },

    /**
     * Subscribe to WhatsApp sending progress events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppProgress: (callback: (data: WhatsAppProgressData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: WhatsAppProgressData) => {
        callback(data);
      };
      ipcRenderer.on('whatsapp:progress', listener);

      return () => {
        ipcRenderer.removeListener('whatsapp:progress', listener);
      };
    },

    /**
     * Subscribe to WhatsApp sending complete events
     * @returns Cleanup function to remove listener
     */
    onWhatsAppComplete: (callback: (data: WhatsAppCompleteData) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: WhatsAppCompleteData) => {
        callback(data);
      };
      ipcRenderer.on('whatsapp:complete', listener);

      return () => {
        ipcRenderer.removeListener('whatsapp:complete', listener);
      };
    },
  },
};

// ============================================================================
// Expose API to Renderer
// ============================================================================

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

// ============================================================================
// TypeScript Global Type Declaration
// ============================================================================

declare global {
  interface Window {
    electronAPI: {
      // Platform & App
      platform: string;
      getVersion: () => Promise<IpcResponse<string>>;

      // Templates (6)
      templates: {
        list: () => Promise<IpcResponse>;
        get: (id: string) => Promise<IpcResponse>;
        upload: (data: unknown) => Promise<IpcResponse>;
        update: (id: string, data: unknown) => Promise<IpcResponse>;
        delete: (id: string) => Promise<IpcResponse>;
        previewTemplate: (id: string) => Promise<IpcResponse>;
      };

      // Excel (4)
      excel: {
        list: () => Promise<IpcResponse>;
        get: (id: string) => Promise<IpcResponse>;
        parse: (data: unknown) => Promise<IpcResponse>;
        delete: (id: string) => Promise<IpcResponse>;
      };

      // Mappings (5)
      mappings: {
        list: (templateId?: string) => Promise<IpcResponse>;
        get: (id: string) => Promise<IpcResponse>;
        create: (data: unknown) => Promise<IpcResponse>;
        update: (id: string, data: unknown) => Promise<IpcResponse>;
        delete: (id: string) => Promise<IpcResponse>;
      };

      // Generation (8)
      generation: {
        start: (data: unknown) => Promise<IpcResponse>;
        status: (jobId: string) => Promise<IpcResponse>;
        progress: (jobId: string) => Promise<IpcResponse>;
        cancel: (jobId: string) => Promise<IpcResponse>;
        pause: (jobId: string) => Promise<IpcResponse>;
        resume: (jobId: string) => Promise<IpcResponse>;
        download: (jobId: string) => Promise<IpcResponse>;
        downloadDocument: (jobId: string, documentId: string) => Promise<IpcResponse>;
      };

      // Jobs (3)
      jobs: {
        list: (options?: unknown) => Promise<IpcResponse>;
        get: (jobId: string) => Promise<IpcResponse>;
        delete: (jobId: string) => Promise<IpcResponse>;
      };

      // Storage (2)
      storage: {
        download: (options: unknown) => Promise<IpcResponse>;
        cleanup: (options?: unknown) => Promise<IpcResponse>;
      };

      // Dialogs (2)
      dialogs: {
        open: (options?: unknown) => Promise<IpcResponse>;
        save: (options?: unknown) => Promise<IpcResponse>;
      };

      // Notifications (7)
      notifications: {
        send: (data: unknown) => Promise<IpcResponse>;
        getQueue: (options?: unknown) => Promise<IpcResponse>;
        processQueue: (options?: unknown) => Promise<IpcResponse>;
        getStats: () => Promise<IpcResponse>;
        testConnection: (channelType: string) => Promise<IpcResponse>;
        clearQueue: (options?: unknown) => Promise<IpcResponse>;
        getAvailableChannels: () => Promise<IpcResponse>;
      };

      // System (2)
      system: {
        getConverterInfo: () => Promise<IpcResponse>;
        getAvailableConverters: () => Promise<IpcResponse>;
      };

      // SMTP (6)
      smtp: {
        save: (data: unknown) => Promise<IpcResponse>;
        get: () => Promise<IpcResponse>;
        list: () => Promise<IpcResponse>;
        delete: (id: string) => Promise<IpcResponse>;
        test: (id: string) => Promise<IpcResponse>;
        setActive: (id: string) => Promise<IpcResponse>;
      };

      // Email Templates (7)
      emailTemplates: {
        list: () => Promise<IpcResponse>;
        get: (id: string) => Promise<IpcResponse>;
        getDefault: () => Promise<IpcResponse>;
        create: (data: unknown) => Promise<IpcResponse>;
        update: (id: string, data: unknown) => Promise<IpcResponse>;
        delete: (id: string) => Promise<IpcResponse>;
        setDefault: (id: string) => Promise<IpcResponse>;
      };

      // Email Sending (4)
      emailSending: {
        sendForJob: (data: unknown) => Promise<IpcResponse>;
        sendSingle: (data: unknown) => Promise<IpcResponse>;
        getJobEmailStatus: (jobId: string) => Promise<IpcResponse>;
        getJobHistory: (jobId: string) => Promise<IpcResponse>;
      };

      // WhatsApp Settings (5)
      whatsapp: {
        getStatus: () => Promise<IpcResponse>;
        startAuth: () => Promise<IpcResponse>;
        disconnect: () => Promise<IpcResponse>;
        testSend: (phone: string) => Promise<IpcResponse>;
        checkNumber: (phone: string) => Promise<IpcResponse>;
      };

      // WhatsApp Sending (4)
      whatsappSending: {
        sendForJob: (data: unknown) => Promise<IpcResponse>;
        sendSingle: (data: unknown) => Promise<IpcResponse>;
        getJobStatus: (jobId: string) => Promise<IpcResponse>;
        getJobHistory: (jobId: string) => Promise<IpcResponse>;
      };

      // Storage Settings (6)
      storageSettings: {
        get: () => Promise<IpcResponse>;
        save: (data: unknown) => Promise<IpcResponse>;
        browse: (options?: unknown) => Promise<IpcResponse>;
        validate: (data: unknown) => Promise<IpcResponse>;
        stats: () => Promise<IpcResponse>;
        reset: () => Promise<IpcResponse>;
      };

      // Events
      events: {
        onGenerationProgress: (callback: (data: GenerationProgressData) => void) => () => void;
        onEmailProgress: (callback: (data: EmailProgressData) => void) => () => void;
        onEmailComplete: (callback: (data: EmailCompleteData) => void) => () => void;
        onWhatsAppQR: (callback: (data: WhatsAppQRData) => void) => () => void;
        onWhatsAppConnected: (callback: (data: WhatsAppConnectedData) => void) => () => void;
        onWhatsAppDisconnected: (callback: (data: WhatsAppDisconnectedData) => void) => () => void;
        onWhatsAppProgress: (callback: (data: WhatsAppProgressData) => void) => () => void;
        onWhatsAppComplete: (callback: (data: WhatsAppCompleteData) => void) => () => void;
      };
    };
  }
}

export {};
