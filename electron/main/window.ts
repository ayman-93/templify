/**
 * Window Manager
 * Centralizes BrowserWindow creation and management
 */
import { app, BrowserWindow, shell } from 'electron';
import path from 'path';

let mainWindow: BrowserWindow | null = null;

// Determine if we're in development mode
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

/**
 * Create the main application window
 */
export function createMainWindow(): BrowserWindow {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'Templify',
    show: false, // Don't show until ready
    webPreferences: {
      // Security defaults
      contextIsolation: true,
      nodeIntegration: false,
      // Sandbox disabled only on Linux for GPU compatibility (vaapi SIGSEGV workaround)
      // Enabled on Windows and macOS for improved security
      sandbox: process.platform !== 'linux',
      // Preload script for safe IPC
      preload: path.join(__dirname, '../preload/index.js'),
    },
  });

  // Show window when ready to prevent visual flash
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Load the app
  if (isDev) {
    // Development: load from Vite dev server
    mainWindow.loadURL('http://localhost:3000');
    // Open DevTools in development (configurable via OPEN_DEVTOOLS env var)
    if (process.env.OPEN_DEVTOOLS !== 'false') {
      mainWindow.webContents.openDevTools();
    }
  } else {
    // Production: load from Vite build output (dist-renderer)
    mainWindow.loadFile(path.join(__dirname, '../../../../dist-renderer/index.html'));
  }

  // Handle external links - open in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Clean up on close
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

/**
 * Get the main window instance
 */
export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

/**
 * Focus the main window
 */
export function focusMainWindow(): void {
  if (mainWindow) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
  }
}

/**
 * Send message to renderer
 * Placeholder for Phase 2.4 - used for progress updates, etc.
 */
export function sendToRenderer(channel: string, ...args: unknown[]): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}
