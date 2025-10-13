/**
 * Document Generation API Client
 *
 * Pure API client for document generation operations.
 * No business logic - just HTTP calls with proper typing.
 *
 * Following Clean Architecture:
 * - Infrastructure layer
 * - Framework-independent
 * - Reusable across components
 */

// ============================================================================
// Types
// ============================================================================

export interface GenerateDocumentsRequest {
  templateId: string;
  mappingId: string;
  excelFilePath: string;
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
}

export interface JobDocumentsResponse {
  job: {
    id: string;
    status: string;
    documents: Document[];
  };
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
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to generate documents');
    }

    return data;
  }

  /**
   * Fetch job progress for polling
   */
  static async fetchJobProgress(jobId: string): Promise<JobProgressResponse> {
    const response = await fetch(`/api/generate/${jobId}/progress`);

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('Job not found or completed');
      }
      throw new Error('Failed to fetch job progress');
    }

    return response.json();
  }

  /**
   * Fetch job documents list
   */
  static async fetchJobDocuments(jobId: string): Promise<Document[]> {
    const response = await fetch(`/api/generate/${jobId}`);

    if (!response.ok) {
      throw new Error('Failed to fetch documents');
    }

    const data: JobDocumentsResponse = await response.json();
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
    const response = await fetch(
      `/api/generate/${jobId}/documents/${documentId}`
    );

    if (!response.ok) {
      throw new Error('Download failed');
    }

    // Create blob and trigger download
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();

    // Cleanup
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  /**
   * Download all documents as ZIP
   */
  static downloadAllDocuments(jobId: string): void {
    // Trigger browser download by navigating
    window.location.href = `/api/generate/${jobId}/download`;
  }
}
