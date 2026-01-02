/**
 * Microsoft Word Service
 * Detection and path resolution for Microsoft Word installation
 */
import { execSync } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';

// Common Word installation paths on Windows
const WORD_PATHS = [
  // Microsoft 365 / Office 2019+
  'C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE',
  'C:\\Program Files (x86)\\Microsoft Office\\root\\Office16\\WINWORD.EXE',
  // Office 2016
  'C:\\Program Files\\Microsoft Office\\Office16\\WINWORD.EXE',
  'C:\\Program Files (x86)\\Microsoft Office\\Office16\\WINWORD.EXE',
  // Office 2013
  'C:\\Program Files\\Microsoft Office\\Office15\\WINWORD.EXE',
  'C:\\Program Files (x86)\\Microsoft Office\\Office15\\WINWORD.EXE',
  // Office 2010
  'C:\\Program Files\\Microsoft Office\\Office14\\WINWORD.EXE',
  'C:\\Program Files (x86)\\Microsoft Office\\Office14\\WINWORD.EXE',
];

let cachedWordPath: string | null | undefined = undefined;

/**
 * Try to get Word path from Windows registry
 */
function getWordPathFromRegistry(): string | null {
  if (process.platform !== 'win32') {
    return null;
  }

  try {
    // Query registry for Word installation path
    const regQuery = execSync(
      'reg query "HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\WINWORD.EXE" /ve',
      { encoding: 'utf-8', timeout: 5000 }
    );

    // Parse the registry output to extract the path
    const match = regQuery.match(/REG_SZ\s+(.+)/);
    if (match && match[1]) {
      const wordPath = match[1].trim();
      if (existsSync(wordPath)) {
        return wordPath;
      }
    }
  } catch {
    // Registry query failed, will fall back to path checking
  }

  return null;
}

/**
 * Get Microsoft Word executable path
 * Checks registry first, then common installation paths
 */
export function getWordPath(): string | null {
  // Return cached result if available
  if (cachedWordPath !== undefined) {
    return cachedWordPath;
  }

  // Only supported on Windows
  if (process.platform !== 'win32') {
    cachedWordPath = null;
    return null;
  }

  // Try registry first
  const registryPath = getWordPathFromRegistry();
  if (registryPath) {
    cachedWordPath = registryPath;
    return registryPath;
  }

  // Fall back to checking common paths
  for (const wordPath of WORD_PATHS) {
    if (existsSync(wordPath)) {
      cachedWordPath = wordPath;
      return wordPath;
    }
  }

  cachedWordPath = null;
  return null;
}

/**
 * Check if Microsoft Word is available
 */
export function isWordAvailable(): boolean {
  return getWordPath() !== null;
}

/**
 * Clear cached Word path (useful for testing)
 */
export function clearWordPathCache(): void {
  cachedWordPath = undefined;
}
