/**
 * Storage Settings IPC Handler
 * Manages user-configurable storage paths for templates, Excel files, and generated documents
 *
 * Channels:
 * - storageSettings:get - Get current storage settings
 * - storageSettings:save - Save storage path settings
 * - storageSettings:browse - Open native folder picker dialog
 * - storageSettings:validate - Validate a storage path
 * - storageSettings:stats - Get storage statistics (file count, size per category)
 * - storageSettings:reset - Reset to default paths
 */
import { ipcMain, dialog, BrowserWindow } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { getMainWindow } from '../window';
import { loggers } from '../../../shared/utils/logger';
import {
  setCustomPaths,
  clearPathCache,
  getDefaultPaths,
  getStoragePaths,
} from '../../../shared/utils/app-paths';
import { existsSync, statSync, readdirSync, accessSync, constants } from 'fs';
import path from 'path';

const logger = loggers.ipc;

// Types for storage settings
interface StorageSettingsData {
  templatesPath?: string | null;
  excelPath?: string | null;
  generatedPath?: string | null;
}

interface BrowseOptions {
  title?: string;
  defaultPath?: string;
  category?: 'templates' | 'excel' | 'generated';
}

interface StorageStats {
  templates: { count: number; size: number };
  excel: { count: number; size: number };
  generated: { count: number; size: number };
}

/**
 * Get directory statistics (file count and total size)
 */
function getDirectoryStats(dirPath: string): { count: number; size: number } {
  try {
    if (!existsSync(dirPath)) {
      return { count: 0, size: 0 };
    }

    let count = 0;
    let size = 0;

    const files = readdirSync(dirPath, { withFileTypes: true });
    for (const file of files) {
      if (file.isFile()) {
        count++;
        const filePath = path.join(dirPath, file.name);
        try {
          const stats = statSync(filePath);
          size += stats.size;
        } catch {
          // Skip files that can't be read
        }
      }
    }

    return { count, size };
  } catch (error) {
    logger.error('Error getting directory stats', { error: error instanceof Error ? error.message : String(error) });
    return { count: 0, size: 0 };
  }
}

/**
 * Validate a directory path
 */
function validatePath(dirPath: string): { valid: boolean; error?: string } {
  try {
    if (!dirPath || dirPath.trim().length === 0) {
      return { valid: false, error: 'Path is empty' };
    }

    if (!existsSync(dirPath)) {
      return { valid: false, error: 'Path does not exist' };
    }

    const stats = statSync(dirPath);
    if (!stats.isDirectory()) {
      return { valid: false, error: 'Path is not a directory' };
    }

    // Check if writable
    try {
      accessSync(dirPath, constants.W_OK);
    } catch {
      return { valid: false, error: 'Path is not writable' };
    }

    return { valid: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { valid: false, error: message };
  }
}

/**
 * Register storage settings IPC handlers
 */
export function registerStorageSettingsHandlers(): void {
  logger.info('Registering storage settings handlers...');

  /**
   * storageSettings:get - Get current storage settings
   */
  ipcMain.handle('storageSettings:get', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const settings = await prisma.storageSettings.findFirst({
        where: { isActive: true },
      });

      const defaults = getDefaultPaths();
      const currentPaths = getStoragePaths();

      return ipcSuccess({
        settings: settings
          ? {
              id: settings.id,
              templatesPath: settings.templatesPath,
              excelPath: settings.excelPath,
              generatedPath: settings.generatedPath,
            }
          : null,
        defaults,
        currentPaths: {
          templates: currentPaths.templates,
          excel: currentPaths.excel,
          generated: currentPaths.generated,
        },
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storageSettings:save - Save storage path settings
   */
  ipcMain.handle('storageSettings:save', async (_event, data: StorageSettingsData) => {
    try {
      const { templatesPath, excelPath, generatedPath } = data;

      // Validate paths if provided
      if (templatesPath) {
        const validation = validatePath(templatesPath);
        if (!validation.valid) {
          return ipcError(new Error(`Templates path: ${validation.error}`));
        }
      }
      if (excelPath) {
        const validation = validatePath(excelPath);
        if (!validation.valid) {
          return ipcError(new Error(`Excel path: ${validation.error}`));
        }
      }
      if (generatedPath) {
        const validation = validatePath(generatedPath);
        if (!validation.valid) {
          return ipcError(new Error(`Generated path: ${validation.error}`));
        }
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Find existing active settings
      const existing = await prisma.storageSettings.findFirst({
        where: { isActive: true },
      });

      let settings;
      if (existing) {
        // Update existing
        settings = await prisma.storageSettings.update({
          where: { id: existing.id },
          data: {
            templatesPath: templatesPath || null,
            excelPath: excelPath || null,
            generatedPath: generatedPath || null,
            updatedAt: new Date(),
          },
        });
      } else {
        // Create new
        settings = await prisma.storageSettings.create({
          data: {
            templatesPath: templatesPath || null,
            excelPath: excelPath || null,
            generatedPath: generatedPath || null,
            isActive: true,
          },
        });
      }

      // Update app-paths cache with new custom paths
      setCustomPaths({
        templatesPath: settings.templatesPath,
        excelPath: settings.excelPath,
        generatedPath: settings.generatedPath,
      });

      logger.info('Storage settings saved:', {
        templatesPath: settings.templatesPath,
        excelPath: settings.excelPath,
        generatedPath: settings.generatedPath,
      });

      return ipcSuccess({
        settings: {
          id: settings.id,
          templatesPath: settings.templatesPath,
          excelPath: settings.excelPath,
          generatedPath: settings.generatedPath,
        },
        message: 'Storage settings saved',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storageSettings:browse - Open native folder picker dialog
   */
  ipcMain.handle('storageSettings:browse', async (_event, options: BrowseOptions = {}) => {
    try {
      const mainWindow = getMainWindow();

      const result = await dialog.showOpenDialog(mainWindow as BrowserWindow, {
        title: options.title || 'Select Folder',
        defaultPath: options.defaultPath,
        properties: ['openDirectory', 'createDirectory'],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return ipcSuccess({ canceled: true, path: null });
      }

      const selectedPath = result.filePaths[0];

      // Validate the selected path
      const validation = validatePath(selectedPath);

      return ipcSuccess({
        canceled: false,
        path: selectedPath,
        valid: validation.valid,
        error: validation.error,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storageSettings:validate - Validate a storage path
   */
  ipcMain.handle('storageSettings:validate', async (_event, data: { path: string }) => {
    try {
      if (!data.path) {
        return ipcError(new Error('Path is required'));
      }

      const validation = validatePath(data.path);

      return ipcSuccess({
        path: data.path,
        valid: validation.valid,
        error: validation.error,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storageSettings:stats - Get storage statistics
   */
  ipcMain.handle('storageSettings:stats', async () => {
    try {
      const paths = getStoragePaths();

      const stats: StorageStats = {
        templates: getDirectoryStats(paths.templates),
        excel: getDirectoryStats(paths.excel),
        generated: getDirectoryStats(paths.generated),
      };

      return ipcSuccess({ stats });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * storageSettings:reset - Reset to default paths
   */
  ipcMain.handle('storageSettings:reset', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      // Delete all storage settings
      await prisma.storageSettings.deleteMany({});

      // Clear custom paths
      setCustomPaths(null);
      clearPathCache();

      const defaults = getDefaultPaths();

      logger.info('Storage settings reset to defaults');

      return ipcSuccess({
        message: 'Storage settings reset to defaults',
        defaults,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Storage settings handlers registered');
}

/**
 * Load storage settings on app startup
 * Call this after database initialization
 */
export async function loadStorageSettings(): Promise<void> {
  try {
    const { prisma } = await import('../../../shared/lib/prisma');

    const settings = await prisma.storageSettings.findFirst({
      where: { isActive: true },
    });

    if (settings) {
      setCustomPaths({
        templatesPath: settings.templatesPath,
        excelPath: settings.excelPath,
        generatedPath: settings.generatedPath,
      });
      logger.info('Loaded custom storage paths:', {
        templatesPath: settings.templatesPath,
        excelPath: settings.excelPath,
        generatedPath: settings.generatedPath,
      });
    } else {
      logger.info('No custom storage settings found, using defaults');
    }
  } catch (error) {
    logger.error('Error loading storage settings', { error: error instanceof Error ? error.message : String(error) });
  }
}
