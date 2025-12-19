/**
 * Storage IPC Handler
 * Replaces: /api/storage/download and /api/storage/cleanup
 *
 * Channels:
 * - storage:download - GET download file from storage
 * - storage:cleanup - POST clean up old files and jobs
 * - storage:stats - GET storage statistics
 * - storage:cleanupTemp - POST clean up temporary files
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import { getStoragePaths } from '../../../shared/shared/utils/app-paths';
import { loggers } from '../../../shared/shared/utils/logger';

const logger = loggers.storage;

// Types for IPC data
interface DownloadOptions {
  key: string;
  expiresIn?: number;
}

interface CleanupOptions {
  olderThanDays?: number;
  directory?: string;
}

/**
 * Register storage IPC handlers
 */
export function registerStorageHandlers(): void {
  logger.info('Registering storage handlers...');

  /**
   * storage:download - Download file from storage
   * Replaces: GET /api/storage/download
   */
  ipcMain.handle('storage:download', async (_event, options: DownloadOptions) => {
    try {
      const { key, expiresIn = 3600 } = options;

      if (!key) {
        return ipcError(new Error('Storage key is required'));
      }

      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');

      const storage = StorageFactory.create();
      const storageType = storage.getType();

      // For S3 storage, return signed URL
      if (storageType === 's3') {
        const result = await storage.getDownloadUrl(key, expiresIn);

        if (!result.success) {
          return ipcError(new Error(result.error || 'Failed to generate download URL'));
        }

        return ipcSuccess({
          url: result.url,
          expiresIn,
        });
      }

      // For local storage, read and return the file
      const storagePaths = getStoragePaths();
      const filePath = path.join(storagePaths.storage, key);

      if (!existsSync(filePath)) {
        return ipcError(new Error('File not found'));
      }

      const fileBuffer = await readFile(filePath);
      const fileName = path.basename(filePath);

      // Determine content type based on extension
      let contentType = 'application/octet-stream';
      if (fileName.endsWith('.docx')) {
        contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      } else if (fileName.endsWith('.pdf')) {
        contentType = 'application/pdf';
      } else if (fileName.endsWith('.xlsx')) {
        contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      } else if (fileName.endsWith('.zip')) {
        contentType = 'application/zip';
      }

      return ipcSuccess({
        fileName,
        buffer: fileBuffer.buffer,
        contentType,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storage:cleanup - Clean up old files and jobs
   * Replaces: POST /api/storage/cleanup
   */
  ipcMain.handle('storage:cleanup', async (_event, options: CleanupOptions = {}) => {
    try {
      const { olderThanDays = 7, directory = 'generated' } = options;

      logger.info('Starting cleanup', { olderThanDays, directory });

      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');
      const { JobRepository } = await import('../../../shared/infrastructure/repositories/job.repository');

      // Clean up old files from storage
      const storage = StorageFactory.create();
      const cleanupResult = await storage.cleanupOldFiles(directory, olderThanDays);

      if (!cleanupResult.success) {
        return ipcError(new Error('Cleanup failed'));
      }

      // Clean up old completed/failed jobs from database
      const jobRepository = new JobRepository();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      const deletedJobsCount = await jobRepository.deleteOldCompletedJobs(cutoffDate);

      logger.info('Cleanup completed', { filesDeleted: cleanupResult.deleted, jobsDeleted: deletedJobsCount });

      return ipcSuccess({
        success: true,
        filesDeleted: cleanupResult.deleted,
        jobsDeleted: deletedJobsCount,
        olderThanDays,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storage:stats - Get storage statistics
   * Returns size and count for each storage category
   */
  ipcMain.handle('storage:stats', async () => {
    try {
      const { getCleanupService } = await import(
        '../../../shared/infrastructure/storage/cleanup-service'
      );

      const cleanupService = getCleanupService();
      const stats = cleanupService.getStorageStats();

      // Get storage paths for reference
      const storagePaths = getStoragePaths();

      return ipcSuccess({
        stats,
        paths: {
          base: storagePaths.base,
          storage: storagePaths.storage,
          database: storagePaths.database,
        },
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storage:cleanupTemp - Clean up all temporary files
   * Called on app startup or manually to clear temp directory
   */
  ipcMain.handle('storage:cleanupTemp', async () => {
    try {
      const { getCleanupService } = await import(
        '../../../shared/infrastructure/storage/cleanup-service'
      );

      const cleanupService = getCleanupService();
      const result = await cleanupService.cleanupAllTemp();

      logger.info('Cleaned temp files', { filesDeleted: result.filesDeleted });

      if (result.errors.length > 0) {
        logger.warn('Cleanup errors', { errors: result.errors });
      }

      return ipcSuccess({
        success: true,
        filesDeleted: result.filesDeleted,
        bytesFreed: result.bytesFreed,
        errors: result.errors,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storage:runPolicyCleanup - Run cleanup based on configured policies
   */
  ipcMain.handle('storage:runPolicyCleanup', async () => {
    try {
      const { runStartupCleanup } = await import(
        '../../../shared/infrastructure/storage/cleanup-service'
      );

      const results = await runStartupCleanup();

      const totalDeleted = results.reduce((sum, r) => sum + r.filesDeleted, 0);
      const totalFreed = results.reduce((sum, r) => sum + r.bytesFreed, 0);
      const allErrors = results.flatMap((r) => r.errors);

      logger.info('Policy cleanup completed', { totalDeleted, totalFreed });

      return ipcSuccess({
        success: true,
        results,
        summary: {
          totalFilesDeleted: totalDeleted,
          totalBytesFreed: totalFreed,
          errors: allErrors,
        },
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Storage handlers registered');
}
