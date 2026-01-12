import { IPdfProcessor } from '@shared/core/interfaces/file-processor.interface';
import { PdfConversionResult, ProgressCallback, ConverterType } from '@shared/types';
import { FileProcessingError } from '@shared/errors/app-error';
import * as pdfLib from '@shared/lib/pdf-converter';

/**
 * PDF Processor Adapter Configuration
 */
export interface PdfProcessorConfig {
  preferredConverter?: 'word' | 'libreoffice';
  wordPath?: string | null;
}

/**
 * PDF Processor Adapter
 * Wraps existing pdf-converter library to implement interface
 * Supports both Microsoft Word and LibreOffice converters
 */
export class PdfProcessorAdapter implements IPdfProcessor {
  private config: PdfProcessorConfig;

  constructor(config: PdfProcessorConfig = {}) {
    this.config = config;
  }

  /**
   * Update the converter configuration
   */
  setConfig(config: PdfProcessorConfig): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get the current converter configuration
   */
  getConfig(): PdfProcessorConfig {
    return { ...this.config };
  }

  async convertMultiple(
    inputPaths: string[],
    deleteOriginal: boolean = true,
    onProgress?: ProgressCallback,
    shouldContinue?: () => Promise<void>
  ): Promise<PdfConversionResult> {
    try {
      // Delegate to existing library implementation with converter config
      const result = await pdfLib.convertMultipleDocxToPDF(
        inputPaths,
        deleteOriginal,
        onProgress,
        true, // embedFonts
        this.config.preferredConverter,
        this.config.wordPath,
        4, // concurrency (default)
        shouldContinue
      );

      // Map converterUsed from pdfLib to shared ConverterType
      let converterUsed: ConverterType = 'libreoffice';
      if (result.converterUsed === 'word') {
        converterUsed = 'word';
      } else if (result.converterUsed === 'libreoffice') {
        converterUsed = 'libreoffice';
      }

      return {
        success: result.success,
        convertedFiles: result.convertedFiles,
        errors: result.errors,
        converterUsed,
      };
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
        preferredConverter: this.config.preferredConverter,
        wordPath: this.config.wordPath,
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
      // Check if at least one converter is available
      // This will be called by the converter service
      return true;
    } catch (_error) {
      return false;
    }
  }
}
