/**
 * Document Generation API Client
 *
 * Pure IPC client for document generation operations.
 * No business logic - just IPC calls with proper typing.
 *
 * Following Clean Architecture:
 * - Infrastructure layer
 * - Framework-independent
 * - Reusable across components
 */

import { ipc, ipcBufferToBlob, downloadBlob } from '@/lib/ipc';

// ============================================================================
// Types
// ============================================================================

export interface GenerateDocumentsRequest {
  templateId: string;
  mappingId: string;
  excelFileId: string;
  headerRowNumber?: number;
  outputFormat?: 'docx' | 'pdf';
  useQueue?: boolean;
}

export interface GenerateDocumentsResponse {
  jobId: string;
  status: string;
  totalRows: number;
  generatedFiles?: number;
  errors?: Array<{ row: number; error: string }>;
  message: string;
  usePolling: boolean;
}

export interface JobProgressResponse {
  jobId: string;
  status: string;
  progress: number;
  totalRows: number;
  processedRows: number;
  errorMessage: string | null;
  isComplete: boolean;
}

export interface Document {
  id: string;
  rowIndex: number;
  fileName: string;
  fileSize: number | null;
  generatedAt: string;
  rowData?: Record<string, unknown>;
  emailSent?: boolean;
  whatsappSent?: boolean;
}

export interface JobDocumentsResponse {
  job: {
    id: string;
    status: string;
    documents: Document[];
  };
}

// IPC download response type
interface DownloadResponse {
  buffer: ArrayBuffer | number[];
  fileName: string;
  contentType: string;
}

// ============================================================================
// API Client
// ============================================================================

export class DocumentGenerationAPI {
  /**
   * Generate documents from template, mapping, and Excel data
   */
  static async generateDocuments(
    request: GenerateDocumentsRequest
  ): Promise<GenerateDocumentsResponse> {
    return ipc.generation.start<GenerateDocumentsResponse>(request);
  }

  /**
   * Fetch job progress for polling
   */
  static async fetchJobProgress(jobId: string): Promise<JobProgressResponse> {
    return ipc.generation.progress<JobProgressResponse>(jobId);
  }

  /**
   * Fetch job documents list
   */
  static async fetchJobDocuments(jobId: string): Promise<Document[]> {
    const data = await ipc.generation.status<JobDocumentsResponse>(jobId);
    return data.job?.documents || [];
  }

  /**
   * Download a single document
   */
  static async downloadDocument(
    jobId: string,
    documentId: string,
    fileName: string
  ): Promise<void> {
    const response = await ipc.generation.downloadDocument<DownloadResponse>(
      jobId,
      documentId
    );

    // Convert IPC buffer to Blob and trigger download
    const blob = ipcBufferToBlob(response);
    downloadBlob(blob, fileName);
  }

  /**
   * Download all documents as ZIP
   */
  static async downloadAllDocuments(jobId: string): Promise<void> {
    const response = await ipc.generation.download<DownloadResponse>(jobId);

    // Convert IPC buffer to Blob and trigger download
    const blob = ipcBufferToBlob(response);
    downloadBlob(blob, response.fileName || `documents-${jobId}.zip`);
  }
}
