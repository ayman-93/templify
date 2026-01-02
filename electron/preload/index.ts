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
  // Templates (5 channels)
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

    /** Download all documents as ZIP */
    download: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:download', jobId),

    /** Download individual document */
    downloadDocument: (jobId: string, documentId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('generation:downloadDocument', jobId, documentId),
  },

  // -------------------------------------------------------------------------
  // Jobs (2 channels)
  // -------------------------------------------------------------------------
  jobs: {
    /** List all jobs with pagination, filtering, and sorting */
    list: (options?: unknown): Promise<IpcResponse> =>
      ipcRenderer.invoke('jobs:list', options),

    /** Get job by ID */
    get: (jobId: string): Promise<IpcResponse> =>
      ipcRenderer.invoke('jobs:get', jobId),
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

      // Templates (5)
      templates: {
        list: () => Promise<IpcResponse>;
        get: (id: string) => Promise<IpcResponse>;
        upload: (data: unknown) => Promise<IpcResponse>;
        update: (id: string, data: unknown) => Promise<IpcResponse>;
        delete: (id: string) => Promise<IpcResponse>;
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

      // Generation (6)
      generation: {
        start: (data: unknown) => Promise<IpcResponse>;
        status: (jobId: string) => Promise<IpcResponse>;
        progress: (jobId: string) => Promise<IpcResponse>;
        cancel: (jobId: string) => Promise<IpcResponse>;
        download: (jobId: string) => Promise<IpcResponse>;
        downloadDocument: (jobId: string, documentId: string) => Promise<IpcResponse>;
      };

      // Jobs (2)
      jobs: {
        list: (options?: unknown) => Promise<IpcResponse>;
        get: (jobId: string) => Promise<IpcResponse>;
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

      // Events
      events: {
        onGenerationProgress: (callback: (data: GenerationProgressData) => void) => () => void;
      };
    };
  }
}

export {};
