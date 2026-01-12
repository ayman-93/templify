/**
 * Electron Main Process Entry Point
 * Handles app lifecycle, window creation, and IPC registration
 */
import { app, BrowserWindow } from 'electron';

// Disable GPU acceleration to prevent SIGSEGV on Linux with vaapi issues
app.disableHardwareAcceleration();

import { createMainWindow, getMainWindow } from './window';
import { createApplicationMenu } from './menu';
import { registerAllIpcHandlers } from './ipc';
import { initializeDatabase, closeDatabase } from './services/database.service';
import { loadStorageSettings } from './ipc/storage-settings.handler';
import { QueueFactory } from '../../shared/infrastructure/queue/queue-factory';
import { loggers } from '../../shared/utils/logger';

const logger = loggers.ipc;

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // Focus existing window when second instance is attempted
    const mainWindow = getMainWindow();
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  // App ready - create window and set up IPC
  app.whenReady().then(async () => {
    try {
      // Initialize database first (sets up SQLite in user data directory)
      await initializeDatabase();

      // Load custom storage paths from database
      await loadStorageSettings();

      // Set up application menu
      createApplicationMenu();

      // Create main window
      createMainWindow();

      // Register IPC handlers
      registerIpcHandlers();
    } catch (error) {
      logger.error('Failed to initialize app', { error });
      app.quit();
    }
  });

  // Quit when all windows are closed (except on macOS)
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  // macOS: recreate window when dock icon is clicked
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });

  // Graceful shutdown
  app.on('before-quit', async () => {
    // Close queue first to stop any pending jobs
    try {
      await QueueFactory.closeQueue();
    } catch {
      // Queue may not have been initialized
    }
    // Close database connection gracefully
    await closeDatabase();
  });
}

/**
 * Register IPC handlers
 * Phase 2.4: Calls centralized IPC registration hub
 */
function registerIpcHandlers(): void {
  registerAllIpcHandlers();
}
