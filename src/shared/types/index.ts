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
 * Excel cell value types
 */
export type ExcelCellValue = string | number | boolean | null;

/**
 * Excel row data (column name to cell value mapping)
 */
export type ExcelRow = Record<string, ExcelCellValue>;

/**
 * Job return value from queue processing
 * Can be any structure depending on job type
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JobReturnValue = any;

/**
 * Document data for DOCX processing
 * Flexible structure to handle various template data
 */
export type DocumentData = Record<string, unknown>;

/**
 * Excel data structure
 * Uses ExcelRow (with typed cell values) for Excel parsing
 */
export interface ExcelData {
  columns: string[];
  rows: ExcelRow[];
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
// Generic API response can contain any data type depending on endpoint
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    code: string;
    // Error details can contain various diagnostic information
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

/**
 * Frontend component types
 */

// Template interface for frontend
export interface TemplateData {
  id: string;
  name: string;
  description?: string;
  placeholders: string[];
  filePath: string;
  originalName: string;
  fileSize?: number;
  createdAt: string;
}

// Excel file interface for frontend lists
export interface ExcelFileData {
  id: string;
  name: string;
  filePath: string;
  originalName: string;
  headerRowNumber: number;
  totalRows: number;
  totalColumns: number;
  columns: string[];
  sheetNames: string[];
  fileSize?: number;
  createdAt: string;
  _count?: {
    jobs: number;
    mappings: number;
  };
}

// Mapping interface for frontend
export interface MappingData {
  id: string;
  name: string;
  mappingConfig: MappingConfig;
  template: {
    id: string;
    name: string;
  };
  createdAt: string;
}

// Document interface for generated documents
export interface GeneratedDocumentData {
  id: string;
  fileName: string;
  filePath: string;
  rowIndex: number;
  status: 'SUCCESS' | 'FAILED';
  error?: string;
  createdAt: string;
}

// Job progress data from API
export interface JobProgressData {
  progress: number;
  processedRows: number;
  isComplete: boolean;
  errorMessage?: string;
}

// Job list item for documents page
export interface JobListItem {
  id: string;
  status: JobStatus;
  createdAt: string;
  completedAt: string | null;
  totalRows: number;
  processedRows: number;
  template: {
    id: string;
    name: string;
  };
  excelFile: {
    id: string;
    name: string;
  } | null;
  mapping: {
    id: string;
    name: string;
  };
  documentCount: number;
  successfulDocs: number;
  errorCount: number;
  successRate: number;
}

// Job list response with pagination
export interface JobListResponse {
  jobs: JobListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Job list query parameters
export interface JobListParams {
  page?: number;
  limit?: number;
  status?: JobStatus;
  sortBy?: 'createdAt' | 'completedAt' | 'status';
  sortOrder?: 'asc' | 'desc';
}
