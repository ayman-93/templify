/**
 * App Paths Utility
 * Cross-platform application data paths for Templify desktop app
 *
 * Directory Structure:
 * %APPDATA%/Templify/  (Windows)
 * ~/Library/Application Support/Templify/  (macOS)
 * ~/.config/templify/  (Linux)
 * │
 * ├── data/
 * │   └── templify.db              # SQLite database
 * │
 * ├── storage/
 * │   ├── templates/               # Uploaded DOCX templates
 * │   ├── excel/                   # Uploaded Excel files
 * │   ├── generated/               # Generated documents
 * │   └── temp/                    # Temporary processing files
 * │
 * ├── logs/
 * │   ├── app.log                  # Application logs
 * │   └── error.log                # Error logs
 * │
 * └── config/
 *     └── settings.json            # User preferences
 */
import path from 'path';
import os from 'os';
import { existsSync, mkdirSync } from 'fs';

const APP_NAME = 'Templify';

/**
 * Storage paths interface
 */
export interface StoragePaths {
  base: string;
  data: string;
  database: string;
  storage: string;
  templates: string;
  excel: string;
  generated: string;
  temp: string;
  logs: string;
  config: string;
}

/**
 * Cached paths instance
 */
let cachedPaths: StoragePaths | null = null;

/**
 * Custom paths configured by user (null = use defaults)
 */
let customPaths: {
  templatesPath?: string | null;
  excelPath?: string | null;
  generatedPath?: string | null;
} | null = null;

/**
 * Check if running in Electron main process
 */
function isElectronMain(): boolean {
  return (
    typeof process !== 'undefined' &&
    process.versions != null &&
    process.versions.electron != null &&
    process.type === 'browser'
  );
}

/**
 * Get Electron app module if available
 */
function getElectronApp(): { getPath: (name: string) => string } | null {
  if (isElectronMain()) {
    try {
      // Dynamic require to avoid bundling issues
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const electron = require('electron');
      return electron.app;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Get the base application data directory
 * Uses Electron's app.getPath('userData') when available,
 * otherwise falls back to OS-specific paths
 */
export function getAppDataPath(): string {
  // Try Electron's userData path first
  const electronApp = getElectronApp();
  if (electronApp) {
    try {
      return electronApp.getPath('userData');
    } catch {
      // Fall through to OS-specific paths
    }
  }

  // OS-specific fallback paths
  if (process.platform === 'win32') {
    // Windows: %APPDATA%\Templify
    return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), APP_NAME);
  } else if (process.platform === 'darwin') {
    // macOS: ~/Library/Application Support/Templify
    return path.join(os.homedir(), 'Library', 'Application Support', APP_NAME);
  } else {
    // Linux/Unix: ~/.config/templify
    return path.join(
      process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'),
      APP_NAME.toLowerCase()
    );
  }
}

/**
 * Set custom storage paths from user configuration
 * Pass null values to use defaults for specific categories
 */
export function setCustomPaths(paths: {
  templatesPath?: string | null;
  excelPath?: string | null;
  generatedPath?: string | null;
} | null): void {
  customPaths = paths;
  cachedPaths = null; // Clear cache to force recalculation
}

/**
 * Clear the path cache (forces recalculation on next access)
 */
export function clearPathCache(): void {
  cachedPaths = null;
}

/**
 * Get default storage paths (without custom overrides)
 */
export function getDefaultPaths(): { templates: string; excel: string; generated: string } {
  const base = getAppDataPath();
  return {
    templates: path.join(base, 'storage', 'templates'),
    excel: path.join(base, 'storage', 'excel'),
    generated: path.join(base, 'storage', 'generated'),
  };
}

/**
 * Get all storage paths for the application
 * Paths are cached after first call for performance
 * Custom paths (if set) override the default storage locations
 */
export function getStoragePaths(): StoragePaths {
  if (cachedPaths) {
    return cachedPaths;
  }

  const base = getAppDataPath();
  const defaults = {
    templates: path.join(base, 'storage', 'templates'),
    excel: path.join(base, 'storage', 'excel'),
    generated: path.join(base, 'storage', 'generated'),
  };

  cachedPaths = {
    base,
    data: path.join(base, 'data'),
    database: path.join(base, 'data', 'templify.db'),
    storage: path.join(base, 'storage'),
    templates: customPaths?.templatesPath || defaults.templates,
    excel: customPaths?.excelPath || defaults.excel,
    generated: customPaths?.generatedPath || defaults.generated,
    temp: path.join(base, 'storage', 'temp'),
    logs: path.join(base, 'logs'),
    config: path.join(base, 'config'),
  };

  return cachedPaths;
}

/**
 * Ensure all required directories exist
 * Call this during app initialization
 */
export function ensureStorageDirectories(): void {
  const paths = getStoragePaths();

  const directories = [
    paths.data,
    paths.storage,
    paths.templates,
    paths.excel,
    paths.generated,
    paths.temp,
    paths.logs,
    paths.config,
  ];

  for (const dir of directories) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Get the database connection URL for Prisma
 * Returns SQLite file URL
 */
export function getDatabaseUrl(): string {
  const paths = getStoragePaths();
  // Ensure data directory exists before returning URL
  if (!existsSync(paths.data)) {
    mkdirSync(paths.data, { recursive: true });
  }
  return `file:${paths.database}`;
}

/**
 * Get storage path for a specific category
 */
export function getStoragePath(category: 'templates' | 'excel' | 'generated' | 'temp'): string {
  const paths = getStoragePaths();
  return paths[category];
}
