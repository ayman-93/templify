import { BaseStorageAdapter } from '../base-storage.adapter';
import { UploadResult, DownloadResult, DeleteResult, FileReference } from '@shared/types';
import { StorageError } from '@shared/errors/app-error';
import { getStoragePaths, StoragePaths } from '@shared/utils/app-paths';
import { loggers } from '@shared/utils/logger';
import path from 'path';
import { existsSync, statSync, rmSync } from 'fs';
import { copyFile, unlink, readdir, stat, mkdir, rm } from 'fs/promises';

const logger = loggers.storage;

/**
 * Local Storage Adapter
 * Stores files on local filesystem with app-specific paths
 */
export class LocalStorageAdapter extends BaseStorageAdapter {
  private readonly storagePaths: StoragePaths;

  constructor(private readonly uploadDir: string) {
    super();
    this.storagePaths = getStoragePaths();
  }

  /**
   * Get the storage paths for this adapter
   */
  getStoragePaths(): StoragePaths {
    return this.storagePaths;
  }

  /**
   * Get the upload directory
   */
  getUploadDir(): string {
    return this.uploadDir;
  }

  async upload(file: FileReference): Promise<UploadResult> {
    try {
      await this.ensureFileExists(file.localPath);

      const storageKey = file.storageKey || path.basename(file.localPath);

      // Route to category-specific path based on storage key prefix
      const destPath = this.resolveStoragePath(storageKey);

      // Ensure destination directory exists
      await this.ensureDirectoryExists(destPath);

      // Copy file to storage location (if not already there)
      const sourcePath = path.resolve(file.localPath);
      const targetPath = path.resolve(destPath);

      if (sourcePath !== targetPath) {
        await copyFile(file.localPath, destPath);
        logger.debug('File copied to storage', { from: sourcePath, to: targetPath });
      }

      return {
        success: true,
        url: destPath,
        key: storageKey,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      };
    }
  }

  async download(storageKey: string, localPath: string): Promise<DownloadResult> {
    try {
      // Route to category-specific path based on storage key prefix
      const sourcePath = this.resolveStoragePath(storageKey);

      if (!existsSync(sourcePath)) {
        throw new StorageError('Source file not found', 'download');
      }

      // If source and destination are the same, no need to copy
      if (path.resolve(sourcePath) === path.resolve(localPath)) {
        return { success: true, localPath };
      }

      await this.ensureDirectoryExists(localPath);
      await copyFile(sourcePath, localPath);

      return {
        success: true,
        localPath,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Download failed',
      };
    }
  }

  async delete(storageKey: string): Promise<DeleteResult> {
    try {
      // Route to category-specific path based on storage key prefix
      const filePath = this.resolveStoragePath(storageKey);

      if (existsSync(filePath)) {
        await unlink(filePath);
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Delete failed',
      };
    }
  }

  async getDownloadUrl(storageKey: string, _expiresIn?: number): Promise<{ success: boolean; url?: string; error?: string }> {
    try {
      // For local storage, return API endpoint
      const url = `/api/storage/download?key=${encodeURIComponent(storageKey)}`;
      return { success: true, url };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate download URL',
      };
    }
  }

  async listFiles(prefix: string): Promise<string[]> {
    try {
      // Route to category-specific path based on prefix
      const dirPath = this.resolveStoragePath(prefix);

      if (!existsSync(dirPath)) {
        return [];
      }

      const files = await readdir(dirPath);
      return files.map((f) => path.join(prefix, f));
    } catch (error) {
      throw new StorageError(
        'Failed to list files',
        'list',
        error instanceof Error ? error : undefined
      );
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    // Route to category-specific path based on storage key prefix
    const filePath = this.resolveStoragePath(storageKey);
    return existsSync(filePath);
  }

  async getMetadata(storageKey: string): Promise<{ size: number; contentType?: string; lastModified?: Date }> {
    try {
      // Route to category-specific path based on storage key prefix
      const filePath = this.resolveStoragePath(storageKey);

      if (!existsSync(filePath)) {
        throw new StorageError('File not found', 'download');
      }

      const stats = statSync(filePath);

      return {
        size: stats.size,
        lastModified: stats.mtime,
      };
    } catch (error) {
      throw new StorageError(
        'Failed to get file metadata',
        'download',
        error instanceof Error ? error : undefined
      );
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      // Check if upload directory exists and is writable
      if (!existsSync(this.uploadDir)) {
        await mkdir(this.uploadDir, { recursive: true });
      }
      return true;
    } catch (error) {
      logger.error('Local storage connection test failed', { error });
      return false;
    }
  }

  getType(): 'local' {
    return 'local';
  }

  async cleanupOldFiles(directory: string, olderThanDays: number): Promise<{ success: boolean; deleted: number; error?: string }> {
    try {
      // Route to category-specific path based on directory prefix
      const dirPath = this.resolveStoragePath(directory);

      if (!existsSync(dirPath)) {
        return { success: true, deleted: 0 };
      }

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      let deleted = 0;
      const files = await readdir(dirPath);

      for (const file of files) {
        const filePath = path.join(dirPath, file);
        const stats = await stat(filePath);

        if (stats.mtime < cutoffDate) {
          await unlink(filePath);
          deleted++;
        }
      }

      return { success: true, deleted };
    } catch (error) {
      return {
        success: false,
        deleted: 0,
        error: error instanceof Error ? error.message : 'Cleanup failed',
      };
    }
  }

  /**
   * Create a temporary directory with a unique prefix
   * @param prefix - Prefix for the temp directory name
   * @returns Path to the created temp directory
   */
  async createTempDir(prefix: string): Promise<string> {
    const tempDir = path.join(this.storagePaths.temp, `${prefix}-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });
    return tempDir;
  }

  /**
   * Cleanup a specific temporary directory
   * Only deletes if the path is within the temp storage directory
   * @param tempDir - Path to the temp directory to clean up
   */
  async cleanupTempDir(tempDir: string): Promise<void> {
    // Security check: only delete if within our temp directory
    const normalizedTempDir = path.normalize(tempDir);
    const normalizedBasePath = path.normalize(this.storagePaths.temp);

    if (!normalizedTempDir.startsWith(normalizedBasePath)) {
      throw new StorageError(
        'Cannot cleanup directory outside of temp storage',
        'delete'
      );
    }

    if (existsSync(tempDir)) {
      await rm(tempDir, { recursive: true, force: true });
    }
  }

  /**
   * Cleanup all temporary files and directories
   * Called on app startup to ensure clean state
   */
  async cleanupAllTemp(): Promise<{ deleted: number; errors: string[] }> {
    const result = { deleted: 0, errors: [] as string[] };
    const tempPath = this.storagePaths.temp;

    if (!existsSync(tempPath)) {
      return result;
    }

    try {
      const entries = await readdir(tempPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(tempPath, entry.name);
        try {
          if (entry.isDirectory()) {
            rmSync(fullPath, { recursive: true, force: true });
          } else {
            await unlink(fullPath);
          }
          result.deleted++;
        } catch (error) {
          result.errors.push(
            `Failed to delete ${entry.name}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }
    } catch (error) {
      result.errors.push(
        `Failed to read temp directory: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }

    return result;
  }

  /**
   * Get path for a specific storage category
   */
  getCategoryPath(category: 'templates' | 'excel' | 'generated' | 'temp'): string {
    return this.storagePaths[category];
  }

  /**
   * Resolve storage key to full file path based on category prefix
   * Routes files to custom paths if configured
   */
  private resolveStoragePath(storageKey: string): string {
    // Check for category prefixes and route to appropriate custom path
    if (storageKey.startsWith('templates/')) {
      const relativePath = storageKey.substring('templates/'.length);
      return path.join(this.storagePaths.templates, relativePath);
    }
    if (storageKey.startsWith('excel/')) {
      const relativePath = storageKey.substring('excel/'.length);
      return path.join(this.storagePaths.excel, relativePath);
    }
    if (storageKey.startsWith('generated/')) {
      const relativePath = storageKey.substring('generated/'.length);
      return path.join(this.storagePaths.generated, relativePath);
    }
    if (storageKey.startsWith('temp/')) {
      const relativePath = storageKey.substring('temp/'.length);
      return path.join(this.storagePaths.temp, relativePath);
    }

    // Default: use uploadDir for unrecognized prefixes
    return path.join(this.uploadDir, storageKey);
  }

  /**
   * Ensure a storage category directory exists
   */
  async ensureCategoryDir(category: 'templates' | 'excel' | 'generated' | 'temp'): Promise<string> {
    const categoryPath = this.getCategoryPath(category);
    if (!existsSync(categoryPath)) {
      await mkdir(categoryPath, { recursive: true });
    }
    return categoryPath;
  }
}
