import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import libre from 'libreoffice-convert';
import { loggers } from '@shared/utils/logger';

const logger = loggers.pdf;

const execAsync = promisify(exec);

// Wrap libre.convert to handle both Promise and callback versions
// LibreOffice-convert library has untyped options parameter
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const convertAsync = async (buffer: Buffer, format: string, options: any): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    libre.convert(buffer, format, options, (err: Error | null, data: Buffer) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
};

export type ConverterUsed = 'word' | 'libreoffice' | 'unknown';

export interface PDFConversionOptions {
  inputPath: string;
  outputPath?: string; // If not provided, will use input path with .pdf extension
  embedFonts?: boolean; // Whether to embed fonts in PDF (default: true)
  preferredConverter?: 'word' | 'libreoffice'; // Which converter to use (default: auto-detect)
  wordPath?: string | null; // Path to Word executable (for Word conversion)
}

export interface PDFConversionResult {
  success: boolean;
  outputPath?: string;
  error?: string;
  converterUsed?: ConverterUsed;
}

/**
 * Convert using Microsoft Word via PowerShell COM automation
 * Word provides excellent PDF output quality and font embedding
 */
async function convertWithWord(
  inputPath: string,
  outputPath: string
): Promise<void> {
  // Use absolute paths - PowerShell COM requires full paths
  const absInputPath = path.resolve(inputPath).replace(/\\/g, '/');
  const absOutputPath = path.resolve(outputPath).replace(/\\/g, '/');

  // PowerShell script as single line with semicolons separating statements
  // ExportAsFixedFormat with wdExportFormatPDF (17) format
  const psScript = `$word = New-Object -ComObject Word.Application; $word.Visible = $false; $word.DisplayAlerts = 0; try { $doc = $word.Documents.Open('${absInputPath}'); $doc.ExportAsFixedFormat('${absOutputPath}', 17); $doc.Close([ref]$false) } finally { $word.Quit(); [System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null }`;

  // Execute PowerShell script
  const command = `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psScript.replace(/"/g, '\\"')}"`;

  logger.debug('Converting with Microsoft Word', { inputPath: absInputPath, outputPath: absOutputPath });

  await execAsync(command, { timeout: 60000 }); // 60 second timeout

  // Verify output was created
  if (!existsSync(absOutputPath)) {
    throw new Error('Word conversion completed but output file was not created');
  }

  logger.debug('Word conversion successful', { outputPath: absOutputPath });
}

/**
 * Convert using direct LibreOffice CLI for better font embedding control
 */
async function convertWithLibreOfficeCLI(
  inputPath: string,
  outputPath: string
): Promise<void> {
  // LibreOffice 7.3+ supports JSON FilterOptions format
  // Using direct CLI gives us better control over font embedding
  const filterOptions = JSON.stringify({
    EmbedStandardFonts: { type: 'boolean', value: 'true' },
    UseTaggedPDF: { type: 'boolean', value: 'true' },
  });

  const outputDir = path.dirname(outputPath);
  const inputFileName = path.basename(inputPath);

  // Convert using LibreOffice CLI with FilterOptions
  const command = `libreoffice --headless --invisible --convert-to "pdf:writer_pdf_Export:${filterOptions}" --outdir "${outputDir}" "${inputPath}"`;

  logger.debug('Executing LibreOffice CLI', { command });

  await execAsync(command);

  // LibreOffice outputs with same name but .pdf extension
  const generatedPath = path.join(outputDir, inputFileName.replace(/\.docx$/i, '.pdf'));

  // Rename if output path is different
  if (generatedPath !== outputPath) {
    const fs = await import('fs/promises');
    await fs.rename(generatedPath, outputPath);
  }
}

/**
 * Convert a .docx file to PDF
 *
 * @param options - Conversion options including font embedding and converter preference
 * @returns Conversion result with output path, error, and which converter was used
 *
 * Converter Priority:
 * - If preferredConverter is 'word' and wordPath is provided, uses Microsoft Word
 * - If preferredConverter is 'libreoffice' or Word fails, uses LibreOffice
 *
 * Font Embedding:
 * - Embeds fonts by default to preserve Arabic and other special fonts
 * - Word: Uses ExportAsFixedFormat for excellent font embedding
 * - LibreOffice: Uses CLI with EmbedStandardFonts option
 * - Tagged PDF format for better RTL (right-to-left) text support
 */
export async function convertDocxToPDF(
  options: PDFConversionOptions
): Promise<PDFConversionResult> {
  try {
    const { inputPath, outputPath, embedFonts = true, preferredConverter, wordPath } = options;

    // Verify input file exists
    if (!existsSync(inputPath)) {
      return {
        success: false,
        error: 'Input file does not exist',
        converterUsed: 'unknown',
      };
    }

    // Verify input file is .docx
    if (!inputPath.toLowerCase().endsWith('.docx')) {
      return {
        success: false,
        error: 'Input file must be a .docx file',
        converterUsed: 'unknown',
      };
    }

    // Determine output path
    const finalOutputPath =
      outputPath || inputPath.replace(/\.docx$/i, '.pdf');

    logger.info('Starting PDF conversion', { embedFonts, inputPath, preferredConverter });

    // Try Word first if it's preferred and available
    if (preferredConverter === 'word' && wordPath) {
      try {
        logger.info('Using Microsoft Word for conversion');
        await convertWithWord(inputPath, finalOutputPath);
        return {
          success: true,
          outputPath: finalOutputPath,
          converterUsed: 'word',
        };
      } catch (wordError) {
        logger.warn('Word conversion failed, falling back to LibreOffice', {
          error: wordError instanceof Error ? wordError.message : wordError,
        });
        // Fall through to LibreOffice
      }
    }

    // Use LibreOffice (either as primary or fallback)
    if (embedFonts) {
      try {
        // Try direct LibreOffice CLI first for better font embedding
        logger.debug('Using LibreOffice CLI for font embedding');
        await convertWithLibreOfficeCLI(inputPath, finalOutputPath);

        return {
          success: true,
          outputPath: finalOutputPath,
          converterUsed: 'libreoffice',
        };
      } catch (cliError) {
        logger.warn('CLI conversion failed, falling back to npm package', { error: cliError instanceof Error ? cliError.message : cliError });
        // Fall through to npm package method
      }
    }

    // Fallback: Use libreoffice-convert npm package
    logger.debug('Using libreoffice-convert npm package');
    const docxBuffer = await readFile(inputPath);

    const filterData = embedFonts ? {
      EmbedStandardFonts: true,
      UseTaggedPDF: true,
    } : undefined;

    const pdfBuffer = await convertAsync(docxBuffer, '.pdf', filterData);
    await writeFile(finalOutputPath, pdfBuffer);

    return {
      success: true,
      outputPath: finalOutputPath,
      converterUsed: 'libreoffice',
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      converterUsed: 'unknown',
    };
  }
}

export interface BatchConversionOptions {
  inputPaths: string[];
  deleteOriginal?: boolean;
  onProgress?: (current: number, total: number) => Promise<void>;
  embedFonts?: boolean;
  preferredConverter?: 'word' | 'libreoffice';
  wordPath?: string | null;
}

export interface BatchConversionResult {
  success: boolean;
  convertedFiles: string[];
  errors: Array<{ file: string; error: string }>;
  converterUsed: ConverterUsed;
}

/**
 * Convert multiple .docx files to PDF
 *
 * @param inputPaths - Array of input file paths
 * @param deleteOriginal - Whether to delete original DOCX files after conversion
 * @param onProgress - Optional progress callback
 * @param embedFonts - Whether to embed fonts in PDFs (default: true)
 * @param preferredConverter - Which converter to prefer ('word' or 'libreoffice')
 * @param wordPath - Path to Word executable
 * @returns Conversion results with success status, any errors, and which converter was used
 */
export async function convertMultipleDocxToPDF(
  inputPaths: string[],
  deleteOriginal: boolean = true,
  onProgress?: (current: number, total: number) => Promise<void>,
  embedFonts: boolean = true,
  preferredConverter?: 'word' | 'libreoffice',
  wordPath?: string | null
): Promise<BatchConversionResult> {
  const convertedFiles: string[] = [];
  const errors: Array<{ file: string; error: string }> = [];
  let converterUsed: ConverterUsed = 'unknown';

  logger.info('Starting batch conversion', { fileCount: inputPaths.length, embedFonts, preferredConverter });

  for (const inputPath of inputPaths) {
    const result = await convertDocxToPDF({
      inputPath,
      embedFonts,
      preferredConverter,
      wordPath,
    });

    // Track which converter was used (from first successful conversion)
    if (result.success && result.converterUsed && converterUsed === 'unknown') {
      converterUsed = result.converterUsed;
    }

    if (result.success && result.outputPath) {
      convertedFiles.push(result.outputPath);

      // Delete original DOCX file if requested
      if (deleteOriginal) {
        try {
          const { unlink } = await import('fs/promises');
          await unlink(inputPath);
          logger.debug('Deleted original DOCX', { inputPath });
        } catch (err) {
          logger.warn('Failed to delete DOCX', { inputPath, error: err instanceof Error ? err.message : err });
        }
      }
    } else {
      errors.push({
        file: inputPath,
        error: result.error || 'Unknown error',
      });
    }

    // Call progress callback after each file
    if (onProgress) {
      await onProgress(convertedFiles.length + errors.length, inputPaths.length);
    }
  }

  logger.info('Batch conversion complete', {
    successCount: convertedFiles.length,
    errorCount: errors.length,
    converterUsed,
  });

  return {
    success: errors.length === 0,
    convertedFiles,
    errors,
    converterUsed,
  };
}

/**
 * Convert all .docx files in a directory to PDF
 */
export async function convertDirectoryToPDF(
  directoryPath: string
): Promise<{
  success: boolean;
  convertedFiles: string[];
  errors: Array<{ file: string; error: string }>;
}> {
  try {
    const fs = await import('fs/promises');
    const files = await fs.readdir(directoryPath);

    const docxFiles = files
      .filter((file) => file.toLowerCase().endsWith('.docx'))
      .map((file) => path.join(directoryPath, file));

    return await convertMultipleDocxToPDF(docxFiles);
  } catch (error) {
    return {
      success: false,
      convertedFiles: [],
      errors: [
        {
          file: directoryPath,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      ],
    };
  }
}

/**
 * Check if LibreOffice is available on the system
 */
export async function checkLibreOfficeAvailable(): Promise<boolean> {
  try {
    const { exec } = await import('child_process');
    const { promisify } = await import('util');
    const execAsync = promisify(exec);

    // Try to run LibreOffice version command
    await execAsync('libreoffice --version');
    return true;
  } catch {
    return false;
  }
}
