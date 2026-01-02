/**
 * Converter Service
 * Unified service for managing PDF converters (Word and LibreOffice)
 */
import { getWordPath, isWordAvailable } from './word.service';
import { getLibreOfficePath, isLibreOfficeAvailable } from './libreoffice.service';

export type ConverterType = 'word' | 'libreoffice' | 'none';

export interface ConverterInfo {
  type: ConverterType;
  name: string;
  path: string | null;
  available: boolean;
}

/**
 * Get information about all available converters
 */
export function getAvailableConverters(): ConverterInfo[] {
  const converters: ConverterInfo[] = [];

  // Check Word
  const wordPath = getWordPath();
  converters.push({
    type: 'word',
    name: 'Microsoft Word',
    path: wordPath,
    available: wordPath !== null,
  });

  // Check LibreOffice
  const libreOfficePath = getLibreOfficePath();
  converters.push({
    type: 'libreoffice',
    name: 'LibreOffice',
    path: libreOfficePath,
    available: libreOfficePath !== null,
  });

  return converters;
}

/**
 * Get the active (preferred) converter
 * Priority: Word > LibreOffice
 */
export function getActiveConverter(): ConverterInfo {
  // Word is preferred if available
  if (isWordAvailable()) {
    return {
      type: 'word',
      name: 'Microsoft Word',
      path: getWordPath(),
      available: true,
    };
  }

  // Fall back to LibreOffice
  if (isLibreOfficeAvailable()) {
    return {
      type: 'libreoffice',
      name: 'LibreOffice',
      path: getLibreOfficePath(),
      available: true,
    };
  }

  // No converter available
  return {
    type: 'none',
    name: 'No converter available',
    path: null,
    available: false,
  };
}

/**
 * Check if any PDF converter is available
 */
export function isAnyConverterAvailable(): boolean {
  return isWordAvailable() || isLibreOfficeAvailable();
}
