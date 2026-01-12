/**
 * Shared type definitions used across the application
 */

/**
 * Job status enum
 */
export type JobStatus = 'PENDING' | 'PROCESSING' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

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
 * PDF converter type
 */
export type ConverterType = 'word' | 'libreoffice' | 'none';

/**
 * Converter information for UI display
 */
export interface ConverterInfo {
  type: ConverterType;
  name: string;
  path: string | null;
  available: boolean;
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
  converterUsed?: ConverterType;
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
  progress: number;  // 0-100 percentage of job completion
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

/**
 * Notification types for offline-capable notification system
 */

// Notification channel types
export type ChannelType = 'EMAIL' | 'SMS' | 'WHATSAPP';

// Notification queue status
export type NotificationStatus = 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED';

// Queued notification entity
export interface QueuedNotification {
  id: string;
  channelType: ChannelType;
  recipient: string;
  subject?: string;
  body: string;
  attachments?: string[];
  status: NotificationStatus;
  retryCount: number;
  maxRetries: number;
  lastError?: string;
  createdAt: Date;
  processedAt?: Date;
  nextRetryAt?: Date;
}

// Notification payload for sending
export interface NotificationPayload {
  id?: string;
  recipient: string;
  subject?: string;
  body: string;
  attachments?: string[];
}

// Result of sending a notification
export interface NotificationResult {
  success: boolean;
  messageId?: string;
  error?: string;
  retryable: boolean;
}

// Result of processing the notification queue
export interface ProcessQueueResult {
  processed: number;
  succeeded: number;
  failed: number;
  remaining: number;
}

// Notification queue statistics
export interface NotificationQueueStats {
  pending: number;
  processing: number;
  sent: number;
  failed: number;
  total: number;
}

// Email configuration
export interface EmailConfig {
  host: string;
  port: number;
  secure?: boolean;
  auth: {
    user: string;
    pass: string;
  };
  from: string;
}

// SMS configuration (for future implementation)
export interface SmsConfig {
  provider?: 'twilio' | 'nexmo';
  apiKey: string;
  apiSecret?: string;
  from?: string;
}

// WhatsApp configuration (for future implementation)
export interface WhatsAppConfig {
  apiKey: string;
  phoneNumberId?: string;
}

// Retry policy configuration
export interface RetryPolicyConfig {
  maxRetries: number;
  backoffMs: number;
  backoffMultiplier: number;
}

// Notification system configuration
export interface NotificationsConfig {
  email?: EmailConfig;
  sms?: SmsConfig;
  whatsapp?: WhatsAppConfig;
  retryPolicy?: RetryPolicyConfig;
}
