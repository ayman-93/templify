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
  // Templates (5 methods)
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

    /** Download all documents as ZIP */
    download: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().generation.download(jobId)),

    /** Download individual document */
    downloadDocument: <T = unknown>(jobId: string, documentId: string) =>
      unwrap<T>(getElectronAPI().generation.downloadDocument(jobId, documentId)),
  },

  // ---------------------------------------------------------------------------
  // Jobs (2 methods)
  // ---------------------------------------------------------------------------
  jobs: {
    /** List all jobs with pagination, filtering, and sorting */
    list: <T = unknown>(options?: unknown) => unwrap<T>(getElectronAPI().jobs.list(options)),

    /** Get job by ID */
    get: <T = unknown>(jobId: string) => unwrap<T>(getElectronAPI().jobs.get(jobId)),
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
