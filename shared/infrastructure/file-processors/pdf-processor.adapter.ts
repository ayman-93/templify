import { IPdfProcessor } from '@shared/core/interfaces/file-processor.interface';
import { PdfConversionResult, ProgressCallback } from '@shared/shared/types';
import { FileProcessingError } from '@shared/shared/errors/app-error';
import * as pdfLib from '@shared/lib/pdf-converter';

/**
 * PDF Processor Adapter
 * Wraps existing pdf-converter library to implement interface
 */
export class PdfProcessorAdapter implements IPdfProcessor {
  async convertMultiple(
    inputPaths: string[],
    deleteOriginal: boolean = true,
    onProgress?: ProgressCallback
  ): Promise<PdfConversionResult> {
    try {
      // Delegate to existing library implementation
      const result = await pdfLib.convertMultipleDocxToPDF(
        inputPaths,
        deleteOriginal,
        onProgress
      );

      return result;
    } catch (error) {
      throw new FileProcessingError(
        'Failed to convert documents to PDF',
        inputPaths[0] || 'unknown',
        error instanceof Error ? error : undefined
      );
    }
  }

  async convert(
    inputPath: string,
    outputPath?: string,
    deleteOriginal: boolean = false
  ): Promise<string> {
    try {
      const result = await pdfLib.convertDocxToPDF({
        inputPath,
        outputPath,
      });

      if (!result.success) {
        throw new Error(result.error || 'PDF conversion failed');
      }

      if (!result.outputPath) {
        throw new Error('No output path returned from PDF conversion');
      }

      // Delete original if requested
      if (deleteOriginal) {
        const fs = await import('fs/promises');
        await fs.unlink(inputPath).catch(() => {
          // Ignore errors during cleanup
        });
      }

      return result.outputPath;
    } catch (error) {
      throw new FileProcessingError(
        'Failed to convert document to PDF',
        inputPath,
        error instanceof Error ? error : undefined
      );
    }
  }

  async checkDependencies(): Promise<boolean> {
    try {
      // Try to convert a simple test (if needed)
      // For now, assume LibreOffice is available if we get this far
      return true;
    } catch (_error) {
      return false;
    }
  }
}
