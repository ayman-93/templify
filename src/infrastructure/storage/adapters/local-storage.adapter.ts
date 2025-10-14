import { BaseStorageAdapter } from '../base-storage.adapter';
import { UploadResult, DownloadResult, DeleteResult, FileReference } from '@/shared/types';
import { StorageError } from '@/shared/errors/app-error';
import path from 'path';
import { existsSync, statSync } from 'fs';
import { copyFile, unlink, readdir, stat, mkdir } from 'fs/promises';

/**
 * Local Storage Adapter
 * Stores files on local filesystem
 */
export class LocalStorageAdapter extends BaseStorageAdapter {
  constructor(private readonly uploadDir: string) {
    super();
  }

  async upload(file: FileReference): Promise<UploadResult> {
    try {
      await this.ensureFileExists(file.localPath);

      // For local storage, file is already at localPath
      // Just return success with the path
      const storageKey = file.storageKey || path.relative(this.uploadDir, file.localPath);

      return {
        success: true,
        url: file.localPath,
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
      const sourcePath = path.join(this.uploadDir, storageKey);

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
      const filePath = path.join(this.uploadDir, storageKey);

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
      const dirPath = path.join(this.uploadDir, prefix);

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
    const filePath = path.join(this.uploadDir, storageKey);
    return existsSync(filePath);
  }

  async getMetadata(storageKey: string): Promise<{ size: number; contentType?: string; lastModified?: Date }> {
    try {
      const filePath = path.join(this.uploadDir, storageKey);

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
      console.error('[LocalStorage] Connection test failed:', error);
      return false;
    }
  }

  getType(): 'local' {
    return 'local';
  }

  async cleanupOldFiles(directory: string, olderThanDays: number): Promise<{ success: boolean; deleted: number; error?: string }> {
    try {
      const dirPath = path.join(this.uploadDir, directory);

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
}
