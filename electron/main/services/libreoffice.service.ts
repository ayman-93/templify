/**
 * LibreOffice Service
 * Path resolution for bundled LibreOffice Portable
 */
import { app } from 'electron';
import path from 'path';
import { existsSync } from 'fs';

/**
 * Get LibreOffice executable path
 * Resolves to bundled LibreOffice Portable in production
 */
export function getLibreOfficePath(): string | null {
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  if (isDev) {
    // Development: use system LibreOffice
    // Will be configured via environment variable
    return process.env.LIBREOFFICE_PATH || null;
  }

  // Production: use bundled LibreOffice Portable
  const resourcesPath = process.resourcesPath;
  const possiblePaths = [
    // Windows paths
    path.join(resourcesPath, 'libreoffice-portable', 'App', 'libreoffice', 'program', 'soffice.exe'),
    path.join(resourcesPath, 'libreoffice-portable', 'LibreOfficePortable.exe'),
    // Linux paths (if needed)
    path.join(resourcesPath, 'libreoffice-portable', 'program', 'soffice'),
  ];

  for (const libPath of possiblePaths) {
    if (existsSync(libPath)) {
      return libPath;
    }
  }

  return null;
}

/**
 * Check if LibreOffice is available
 */
export function isLibreOfficeAvailable(): boolean {
  return getLibreOfficePath() !== null;
}
