import { UploadResult, DownloadResult, DeleteResult, FileReference } from '@shared/shared/types';

/**
 * Storage Provider Interface
 * Defines contract for storage operations (S3, local, etc.)
 */
export interface IStorageProvider {
  /**
   * Upload a single file to storage
   */
  upload(file: FileReference): Promise<UploadResult>;

  /**
   * Upload multiple files in parallel
   */
  uploadMultiple(files: FileReference[]): Promise<UploadResult[]>;

  /**
   * Download a file from storage to local path
   */
  download(storageKey: string, localPath: string): Promise<DownloadResult>;

  /**
   * Delete a file from storage
   */
  delete(storageKey: string): Promise<DeleteResult>;

  /**
   * Delete multiple files from storage
   */
  deleteMultiple(storageKeys: string[]): Promise<DeleteResult[]>;

  /**
   * Get a signed download URL for a file
   * @param storageKey - Storage key or URL
   * @param expiresIn - URL expiration time in seconds (default: 3600)
   */
  getDownloadUrl(storageKey: string, expiresIn?: number): Promise<{ success: boolean; url?: string; error?: string }>;

  /**
   * List files with a given prefix
   */
  listFiles(prefix: string): Promise<string[]>;

  /**
   * Check if a file exists in storage
   */
  exists(storageKey: string): Promise<boolean>;

  /**
   * Get file metadata
   */
  getMetadata(storageKey: string): Promise<{
    size: number;
    contentType?: string;
    lastModified?: Date;
  }>;

  /**
   * Test storage connection
   */
  testConnection(): Promise<boolean>;

  /**
   * Get storage type
   */
  getType(): 'local' | 's3';

  /**
   * Clean up old files in a directory
   * @param directory - Directory prefix to clean
   * @param olderThanDays - Delete files older than this many days
   */
  cleanupOldFiles(directory: string, olderThanDays: number): Promise<{ success: boolean; deleted: number; error?: string }>;
}
