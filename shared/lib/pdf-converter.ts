import { readFile, writeFile, unlink, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import libre from 'libreoffice-convert';
import pLimit from 'p-limit';
import { loggers } from '@shared/utils/logger';
import { getStoragePaths } from '@shared/utils/app-paths';

const logger = loggers.pdf;

const execAsync = promisify(exec);

// Default concurrency for parallel PDF conversion
const DEFAULT_PDF_CONCURRENCY = 4;

// Dynamic batch sizing for Word mini-batch processing
const TARGET_BATCHES = 6; // Aim for ~6 progress updates
const MIN_BATCH_SIZE = 3; // Minimum docs per batch
const MAX_BATCH_SIZE = 20; // Maximum docs per batch (avoid huge scripts)

/**
 * Calculate optimal batch size based on total document count
 * Aims for consistent number of progress updates regardless of job size
 */
function calculateBatchSize(totalDocs: number): number {
  const idealSize = Math.ceil(totalDocs / TARGET_BATCHES);
  return Math.max(MIN_BATCH_SIZE, Math.min(MAX_BATCH_SIZE, idealSize));
}

/**
 * Split an array into chunks of specified size
 */
function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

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
 * Process a single mini-batch of documents using one Word COM instance
 * Returns results with local indices (0 to batch.length-1)
 */
async function processWordMiniBatch(
  batch: Array<{ inputPath: string; outputPath: string }>,
  batchIndex: number
): Promise<Array<{ inputPath: string; outputPath: string; success: boolean; error?: string }>> {
  // Build PowerShell script for this batch
  const docConversions = batch.map((doc, index) => {
    const absInputPath = path.resolve(doc.inputPath).replace(/\\/g, '/');
    const absOutputPath = path.resolve(doc.outputPath).replace(/\\/g, '/');
    return `
    try {
      $doc = $word.Documents.Open('${absInputPath}');
      $doc.ExportAsFixedFormat('${absOutputPath}', 17);
      $doc.Close([ref]$false);
      Write-Output "SUCCESS:${index}";
    } catch {
      Write-Output "ERROR:${index}:$($_.Exception.Message)";
    }`;
  }).join('\n');

  const psScript = `
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
${docConversions}
} finally {
  $word.Quit()
  [System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null
}
`.trim();

  // Write script to temp file (use custom path if configured)
  const tempDir = getStoragePaths().temp;
  if (!existsSync(tempDir)) {
    await mkdir(tempDir, { recursive: true });
  }
  const scriptPath = path.join(tempDir, `word_batch_${Date.now()}_${batchIndex}.ps1`);

  try {
    await writeFile(scriptPath, psScript, 'utf-8');
    const command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`;

    const { stdout } = await execAsync(command, {
      timeout: 60000 + (batch.length * 15000),
      maxBuffer: 10 * 1024 * 1024
    });

    // Parse results
    const results: Array<{ inputPath: string; outputPath: string; success: boolean; error?: string }> =
      batch.map((doc) => ({ ...doc, success: false }));

    const lines = stdout.split(/[\r\n]+/).filter(line => line.trim());
    for (const line of lines) {
      if (line.startsWith('SUCCESS:')) {
        const index = parseInt(line.substring(8), 10);
        if (index >= 0 && index < results.length) {
          results[index].success = true;
        }
      } else if (line.startsWith('ERROR:')) {
        const parts = line.substring(6).split(':');
        const index = parseInt(parts[0], 10);
        const error = parts.slice(1).join(':');
        if (index >= 0 && index < results.length) {
          results[index].success = false;
          results[index].error = error;
        }
      }
    }

    // Verify output files exist
    for (const result of results) {
      if (result.success && !existsSync(result.outputPath)) {
        result.success = false;
        result.error = 'Output file was not created';
      }
    }

    await unlink(scriptPath).catch(() => {});
    return results;
  } catch (error) {
    await unlink(scriptPath).catch(() => {});
    return batch.map((doc) => ({
      ...doc,
      success: false,
      error: error instanceof Error ? error.message : 'Batch conversion failed',
    }));
  }
}

/**
 * Convert multiple documents using Word COM with mini-batch processing
 * Dynamically calculates batch size for consistent progress updates
 */
async function convertWithWordBatch(
  documents: Array<{ inputPath: string; outputPath: string }>,
  onDocumentComplete?: (index: number, total: number) => void,
  shouldContinue?: () => Promise<void>
): Promise<Array<{ inputPath: string; outputPath: string; success: boolean; error?: string }>> {
  if (documents.length === 0) {
    return [];
  }

  // Calculate optimal batch size based on document count
  const batchSize = calculateBatchSize(documents.length);

  logger.info('Converting with Microsoft Word (mini-batch)', {
    documentCount: documents.length,
    batchSize,
    expectedBatches: Math.ceil(documents.length / batchSize)
  });

  // Split documents into mini-batches for smooth progress reporting
  const batches = chunkArray(documents, batchSize);
  const allResults: Array<{ inputPath: string; outputPath: string; success: boolean; error?: string }> = [];
  let completedCount = 0;

  for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
    // Check if we should continue BEFORE starting this batch
    // This allows pause/cancel to take effect between batches
    if (shouldContinue) {
      await shouldContinue();  // Throws if cancelled, waits if paused
    }

    const batch = batches[batchIdx];
    logger.debug('Processing mini-batch', {
      batchIndex: batchIdx + 1,
      totalBatches: batches.length,
      batchSize: batch.length
    });

    // Process this mini-batch
    const batchResults = await processWordMiniBatch(batch, batchIdx);
    allResults.push(...batchResults);

    // Call progress callback for each document in this batch
    if (onDocumentComplete) {
      for (let i = 0; i < batchResults.length; i++) {
        completedCount++;
        onDocumentComplete(completedCount - 1, documents.length);
      }
    }
  }

  const successCount = allResults.filter(r => r.success).length;
  logger.info('Word batch conversion complete', { successCount, totalCount: documents.length });

  return allResults;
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
  shouldContinue?: () => Promise<void>;  // Called before each batch - throws if should stop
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
 * Convert multiple .docx files to PDF with parallel processing
 *
 * @param inputPaths - Array of input file paths
 * @param deleteOriginal - Whether to delete original DOCX files after conversion
 * @param onProgress - Optional progress callback
 * @param embedFonts - Whether to embed fonts in PDFs (default: true)
 * @param preferredConverter - Which converter to prefer ('word' or 'libreoffice')
 * @param wordPath - Path to Word executable
 * @param concurrency - Number of parallel conversions (default: 4, only used for LibreOffice)
 * @param shouldContinue - Optional callback to check if processing should continue (for pause/cancel)
 * @returns Conversion results with success status, any errors, and which converter was used
 */
export async function convertMultipleDocxToPDF(
  inputPaths: string[],
  deleteOriginal: boolean = true,
  onProgress?: (current: number, total: number) => Promise<void>,
  embedFonts: boolean = true,
  preferredConverter?: 'word' | 'libreoffice',
  wordPath?: string | null,
  concurrency: number = DEFAULT_PDF_CONCURRENCY,
  shouldContinue?: () => Promise<void>
): Promise<BatchConversionResult> {
  const convertedFiles: string[] = [];
  const errors: Array<{ file: string; error: string }> = [];
  let converterUsed: ConverterUsed = 'unknown';
  let completedCount = 0;

  logger.info('Starting batch conversion', {
    fileCount: inputPaths.length,
    embedFonts,
    preferredConverter,
    concurrency,
  });

  // Prepare document list with output paths
  const documents = inputPaths.map((inputPath) => ({
    inputPath,
    outputPath: inputPath.replace(/\.docx$/i, '.pdf'),
  }));

  // Try Word batch conversion if Word is preferred and available
  if (preferredConverter === 'word' && wordPath) {
    logger.info('Using Word batch conversion for all documents');
    converterUsed = 'word';

    const batchResults = await convertWithWordBatch(
      documents,
      (index, total) => {
        completedCount++;
        if (onProgress) {
          onProgress(completedCount, total).catch(() => {});
        }
      },
      shouldContinue
    );

    // Process results
    for (const result of batchResults) {
      if (result.success) {
        convertedFiles.push(result.outputPath);

        // Delete original DOCX file if requested
        if (deleteOriginal) {
          try {
            await unlink(result.inputPath);
            logger.debug('Deleted original DOCX', { inputPath: result.inputPath });
          } catch (err) {
            logger.warn('Failed to delete DOCX', {
              inputPath: result.inputPath,
              error: err instanceof Error ? err.message : err,
            });
          }
        }
      } else {
        errors.push({
          file: result.inputPath,
          error: result.error || 'Unknown error',
        });
      }
    }

    // If Word batch succeeded for all or most documents, return
    if (errors.length === 0 || convertedFiles.length > 0) {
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

    // If Word batch completely failed, fall back to parallel individual conversions
    logger.warn('Word batch conversion failed for all documents, falling back to parallel LibreOffice');
    errors.length = 0; // Reset errors
    converterUsed = 'unknown';
    completedCount = 0;
  }

  // Use parallel processing with p-limit for LibreOffice or fallback
  const limit = pLimit(concurrency);
  logger.info('Using parallel conversion', { concurrency });

  const conversionPromises = documents.map((doc) =>
    limit(async () => {
      const result = await convertDocxToPDF({
        inputPath: doc.inputPath,
        outputPath: doc.outputPath,
        embedFonts,
        preferredConverter: preferredConverter === 'word' ? 'libreoffice' : preferredConverter,
        wordPath: null, // Don't use Word for individual conversions if batch failed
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
            await unlink(doc.inputPath);
            logger.debug('Deleted original DOCX', { inputPath: doc.inputPath });
          } catch (err) {
            logger.warn('Failed to delete DOCX', {
              inputPath: doc.inputPath,
              error: err instanceof Error ? err.message : err,
            });
          }
        }
      } else {
        errors.push({
          file: doc.inputPath,
          error: result.error || 'Unknown error',
        });
      }

      // Update progress
      completedCount++;
      if (onProgress) {
        await onProgress(completedCount, inputPaths.length);
      }

      return result;
    })
  );

  // Wait for all conversions to complete
  await Promise.allSettled(conversionPromises);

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
