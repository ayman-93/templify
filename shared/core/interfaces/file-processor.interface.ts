import { DocumentGenerationResult, PdfConversionResult, ProgressCallback, DocumentData } from '@shared/types';

/**
 * DOCX Processor Interface
 * Defines contract for DOCX document generation
 */
export interface IDocxProcessor {
  /**
   * Generate multiple DOCX documents from template
   * @param templatePath - Path to DOCX template file
   * @param dataRows - Array of data objects to populate template
   * @param outputDir - Directory to save generated documents
   * @param fileNameTemplate - Template for output filenames (supports {{index}})
   * @param onProgress - Optional progress callback
   */
  generateDocuments(
    templatePath: string,
    dataRows: DocumentData[],
    outputDir: string,
    fileNameTemplate?: string,
    onProgress?: ProgressCallback
  ): Promise<DocumentGenerationResult>;

  /**
   * Generate a single DOCX document
   */
  generateDocument(
    templatePath: string,
    data: DocumentData,
    outputPath: string
  ): Promise<void>;

  /**
   * Extract placeholders from DOCX template
   */
  extractPlaceholders(templatePath: string): Promise<string[]>;

  /**
   * Validate template file
   */
  validateTemplate(templatePath: string): Promise<boolean>;
}

/**
 * PDF Processor Interface
 * Defines contract for PDF conversion
 */
export interface IPdfProcessor {
  /**
   * Convert multiple DOCX files to PDF
   * @param inputPaths - Array of DOCX file paths
   * @param deleteOriginal - Whether to delete DOCX after conversion
   * @param onProgress - Optional progress callback
   * @param shouldContinue - Optional callback to check if processing should continue (for pause/cancel)
   */
  convertMultiple(
    inputPaths: string[],
    deleteOriginal?: boolean,
    onProgress?: ProgressCallback,
    shouldContinue?: () => Promise<void>
  ): Promise<PdfConversionResult>;

  /**
   * Convert a single DOCX file to PDF
   */
  convert(
    inputPath: string,
    outputPath?: string,
    deleteOriginal?: boolean
  ): Promise<string>;

  /**
   * Check if LibreOffice is installed
   */
  checkDependencies(): Promise<boolean>;
}

/**
 * Excel Parser Interface
 * Defines contract for Excel file parsing
 */
export interface IExcelParser {
  /**
   * Parse Excel file and return data
   * @param filePath - Path to Excel file
   * @param sheetIndex - Sheet index to parse (0-based)
   * @param headerRowNumber - Row number containing headers (1-based)
   */
  parse(
    filePath: string,
    sheetIndex?: number,
    headerRowNumber?: number
  ): Promise<ExcelParseResult>;

  /**
   * Get sheet names from Excel file
   */
  getSheetNames(filePath: string): Promise<string[]>;

  /**
   * Validate Excel file
   */
  validate(filePath: string): Promise<boolean>;
}

export interface ExcelParseResult {
  success: boolean;
  columns: string[];
  rows: DocumentData[];
  rowCount: number;
  sheetName: string;
  error?: string;
}
