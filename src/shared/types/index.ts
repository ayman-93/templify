/**
 * Shared type definitions used across the application
 */

/**
 * Job status enum
 */
export type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

/**
 * Storage result types
 */
export interface UploadResult {
  success: boolean;
  url?: string;
  key?: string;
  error?: string;
}

export interface DownloadResult {
  success: boolean;
  localPath?: string;
  error?: string;
}

export interface DeleteResult {
  success: boolean;
  error?: string;
}

/**
 * File reference
 */
export interface FileReference {
  localPath: string;
  storageKey?: string;
  contentType?: string;
}

/**
 * Excel data structure
 */
export interface ExcelData {
  columns: string[];
  rows: Record<string, any>[];
  rowCount: number;
}

/**
 * Mapping configuration
 */
export type MappingConfig = Record<string, string>;

/**
 * Generation job data
 */
export interface GenerationJobData {
  jobId: string;
  templateId: string;
  mappingId: string;
  templatePath: string;
  mappingConfig: MappingConfig;
  excelData: ExcelData;
  outputFormat: 'docx' | 'pdf';
}

/**
 * Progress callback
 */
export type ProgressCallback = (current: number, total: number) => Promise<void>;

/**
 * Document generation result
 */
export interface DocumentGenerationResult {
  success: boolean;
  generatedFiles: string[];
  errors: Array<{
    row: number;
    error: string;
  }>;
}

/**
 * PDF conversion result
 */
export interface PdfConversionResult {
  success: boolean;
  convertedFiles: string[];
  errors: Array<{
    file: string;
    error: string;
  }>;
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * API response wrapper
 */
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    code: string;
    details?: Record<string, any>;
  };
}

/**
 * Result type for operations that can fail
 */
export type Result<T, E = Error> =
  | { success: true; value: T }
  | { success: false; error: E };

/**
 * Async result type
 */
export type AsyncResult<T, E = Error> = Promise<Result<T, E>>;

/**
 * Optional type utility
 */
export type Optional<T> = T | null | undefined;

/**
 * Nullable type utility
 */
export type Nullable<T> = T | null;
