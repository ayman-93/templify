import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import libre from 'libreoffice-convert';

// Wrap libre.convert to handle both Promise and callback versions
const convertAsync = async (buffer: Buffer, format: string, options: any): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const result = libre.convert(buffer, format, options, (err: Error | null, data: Buffer) => {
      if (err) reject(err);
      else resolve(data);
    });

    // If convert returns a Promise (newer versions), use that instead
    if (result && typeof result.then === 'function') {
      result.then(resolve).catch(reject);
    }
  });
};

export interface PDFConversionOptions {
  inputPath: string;
  outputPath?: string; // If not provided, will use input path with .pdf extension
}

export interface PDFConversionResult {
  success: boolean;
  outputPath?: string;
  error?: string;
}

/**
 * Convert a .docx file to PDF using LibreOffice
 */
export async function convertDocxToPDF(
  options: PDFConversionOptions
): Promise<PDFConversionResult> {
  try {
    const { inputPath, outputPath } = options;

    // Verify input file exists
    if (!existsSync(inputPath)) {
      return {
        success: false,
        error: 'Input file does not exist',
      };
    }

    // Verify input file is .docx
    if (!inputPath.toLowerCase().endsWith('.docx')) {
      return {
        success: false,
        error: 'Input file must be a .docx file',
      };
    }

    // Determine output path
    const finalOutputPath =
      outputPath || inputPath.replace(/\.docx$/i, '.pdf');

    // Read the .docx file
    const docxBuffer = await readFile(inputPath);

    // Convert to PDF
    const pdfBuffer = await convertAsync(docxBuffer, '.pdf', undefined);

    // Write PDF file
    await writeFile(finalOutputPath, pdfBuffer);

    return {
      success: true,
      outputPath: finalOutputPath,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Convert multiple .docx files to PDF
 */
export async function convertMultipleDocxToPDF(
  inputPaths: string[],
  deleteOriginal: boolean = true,
  onProgress?: (current: number, total: number) => Promise<void>
): Promise<{
  success: boolean;
  convertedFiles: string[];
  errors: Array<{ file: string; error: string }>;
}> {
  const convertedFiles: string[] = [];
  const errors: Array<{ file: string; error: string }> = [];

  console.log(`[PDF Converter] Starting batch conversion of ${inputPaths.length} files...`);

  for (const inputPath of inputPaths) {
    const result = await convertDocxToPDF({ inputPath });

    if (result.success && result.outputPath) {
      convertedFiles.push(result.outputPath);

      // Delete original DOCX file if requested
      if (deleteOriginal) {
        try {
          const { unlink } = await import('fs/promises');
          await unlink(inputPath);
          console.log(`[PDF Converter] Deleted original DOCX: ${inputPath}`);
        } catch (err) {
          console.warn(`[PDF Converter] Failed to delete DOCX: ${inputPath}`, err);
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

  console.log(
    `[PDF Converter] Batch conversion complete: ${convertedFiles.length} success, ${errors.length} errors`
  );

  return {
    success: errors.length === 0,
    convertedFiles,
    errors,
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
