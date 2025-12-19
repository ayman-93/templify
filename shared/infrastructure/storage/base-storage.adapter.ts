import { IStorageProvider } from '@shared/core/interfaces/storage-provider.interface';
import { UploadResult, DownloadResult, DeleteResult, FileReference } from '@shared/shared/types';
import { StorageError } from '@shared/shared/errors/app-error';

/**
 * Base Storage Adapter
 * Provides common functionality for storage implementations
 */
export abstract class BaseStorageAdapter implements IStorageProvider {
  abstract upload(file: FileReference): Promise<UploadResult>;
  abstract download(storageKey: string, localPath: string): Promise<DownloadResult>;
  abstract delete(storageKey: string): Promise<DeleteResult>;
  abstract getDownloadUrl(storageKey: string, expiresIn?: number): Promise<{ success: boolean; url?: string; error?: string }>;
  abstract listFiles(prefix: string): Promise<string[]>;
  abstract exists(storageKey: string): Promise<boolean>;
  abstract getMetadata(storageKey: string): Promise<{ size: number; contentType?: string; lastModified?: Date }>;
  abstract testConnection(): Promise<boolean>;
  abstract getType(): 'local' | 's3';
  abstract cleanupOldFiles(directory: string, olderThanDays: number): Promise<{ success: boolean; deleted: number; error?: string }>;

  /**
   * Upload multiple files in parallel
   * DEFAULT IMPLEMENTATION: Parallel execution for performance
   */
  async uploadMultiple(files: FileReference[]): Promise<UploadResult[]> {
    try {
      // Execute all uploads in parallel for maximum performance
      return await Promise.all(
        files.map(file => this.upload(file))
      );
    } catch (error) {
      throw new StorageError(
        'Failed to upload multiple files',
        'upload',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Delete multiple files in parallel
   * DEFAULT IMPLEMENTATION: Parallel execution for performance
   */
  async deleteMultiple(storageKeys: string[]): Promise<DeleteResult[]> {
    try {
      return await Promise.all(
        storageKeys.map(key => this.delete(key))
      );
    } catch (error) {
      throw new StorageError(
        'Failed to delete multiple files',
        'delete',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Extract storage key from various URL formats
   * Handles: s3://bucket/key, http(s)://endpoint/bucket/key, or plain key
   */
  protected extractStorageKey(urlOrKey: string, bucketName?: string): string {
    // Already a plain storage key (no protocol)
    if (!urlOrKey.startsWith('s3://') && !urlOrKey.startsWith('http://') && !urlOrKey.startsWith('https://')) {
      return urlOrKey;
    }

    // Extract key from S3 URL: s3://bucket/path/to/file
    if (urlOrKey.startsWith('s3://')) {
      const urlParts = urlOrKey.replace('s3://', '').split('/');
      urlParts.shift(); // Remove bucket name
      return urlParts.join('/');
    }

    // Extract key from HTTP URL
    if (urlOrKey.startsWith('http://') || urlOrKey.startsWith('https://')) {
      const url = new URL(urlOrKey);
      let storageKey = url.pathname.startsWith('/') ? url.pathname.substring(1) : url.pathname;

      // Remove bucket name if present in path-style URLs
      if (bucketName && storageKey.startsWith(bucketName + '/')) {
        storageKey = storageKey.substring(bucketName.length + 1);
      }

      return storageKey;
    }

    return urlOrKey;
  }

  /**
   * Validate file exists before operations
   */
  protected async ensureFileExists(localPath: string): Promise<void> {
    const fs = await import('fs');
    if (!fs.existsSync(localPath)) {
      throw new StorageError(
        `File not found: ${localPath}`,
        'upload'
      );
    }
  }

  /**
   * Ensure directory exists
   */
  protected async ensureDirectoryExists(dirPath: string): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    await fs.mkdir(path.dirname(dirPath), { recursive: true });
  }
}
