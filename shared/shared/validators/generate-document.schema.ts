import { z } from 'zod';

/**
 * Schema for document generation request
 */
export const generateDocumentRequestSchema = z.object({
  templateId: z.string().cuid('Invalid template ID format'),
  mappingId: z.string().cuid('Invalid mapping ID format'),
  excelFilePath: z.string().min(1, 'Excel file path is required'),
  headerRowNumber: z.number().int().positive('Header row must be positive').default(1),
  outputFormat: z.enum(['docx', 'pdf']).default('pdf'),
  useQueue: z.boolean().default(true),
});

export type GenerateDocumentRequest = z.infer<typeof generateDocumentRequestSchema>;

/**
 * Schema for template upload
 */
export const uploadTemplateSchema = z.object({
  name: z.string().min(1, 'Template name is required').max(255),
  description: z.string().max(1000).optional(),
  file: z.instanceof(File, { message: 'Template file is required' }),
});

export type UploadTemplateRequest = z.infer<typeof uploadTemplateSchema>;

/**
 * Schema for mapping configuration
 */
export const mappingConfigSchema = z.record(
  z.string().regex(/^{{[^}]+}}$/, 'Placeholder must be in format {{placeholder}}'),
  z.string().min(1, 'Excel column name cannot be empty')
);

export const createMappingSchema = z.object({
  name: z.string().min(1, 'Mapping name is required').max(255),
  templateId: z.string().cuid('Invalid template ID format'),
  mappingConfig: mappingConfigSchema,
});

export type CreateMappingRequest = z.infer<typeof createMappingSchema>;

/**
 * Schema for Excel file upload
 */
export const uploadExcelSchema = z.object({
  name: z.string().min(1, 'Excel file name is required').max(255),
  file: z.instanceof(File, { message: 'Excel file is required' }),
  headerRowNumber: z.number().int().positive('Header row must be positive').default(1),
});

export type UploadExcelRequest = z.infer<typeof uploadExcelSchema>;

/**
 * Schema for job progress query
 */
export const jobProgressQuerySchema = z.object({
  jobId: z.string().cuid('Invalid job ID format'),
});

export type JobProgressQuery = z.infer<typeof jobProgressQuerySchema>;

/**
 * Schema for document download
 */
export const documentDownloadSchema = z.object({
  jobId: z.string().cuid('Invalid job ID format'),
  documentId: z.string().cuid('Invalid document ID format').optional(),
});

export type DocumentDownloadRequest = z.infer<typeof documentDownloadSchema>;

/**
 * Schema for storage cleanup
 */
export const storageCleanupSchema = z.object({
  olderThanDays: z.number().int().positive().max(365).default(7),
  dryRun: z.boolean().default(false),
});

export type StorageCleanupRequest = z.infer<typeof storageCleanupSchema>;

// ============================================================================
// Server-Side Schemas (FormData Validation)
// ============================================================================

/**
 * Server-side schema for template upload FormData validation.
 * File validation is done separately since z.instanceof(File) is browser-only.
 */
export const uploadTemplateServerSchema = z.object({
  name: z.string().min(1, 'Template name is required').max(255, 'Template name too long'),
  description: z.string().max(1000, 'Description too long').optional().nullable(),
});

export type UploadTemplateServerRequest = z.infer<typeof uploadTemplateServerSchema>;

/**
 * Server-side schema for Excel upload FormData validation.
 * Handles string-to-number coercion for FormData fields.
 */
export const uploadExcelServerSchema = z.object({
  name: z.string().max(255, 'Name too long').optional().nullable(),
  sheetIndex: z.coerce.number().int().min(0, 'Sheet index must be non-negative').default(0),
  headerRowNumber: z.coerce.number().int().positive('Header row must be positive').default(1),
  previewOnly: z.preprocess(
    (val) => val === 'true' || val === true,
    z.boolean().default(false)
  ),
  getPreview: z.preprocess(
    (val) => val === 'true' || val === true,
    z.boolean().default(false)
  ),
});

export type UploadExcelServerRequest = z.infer<typeof uploadExcelServerSchema>;
