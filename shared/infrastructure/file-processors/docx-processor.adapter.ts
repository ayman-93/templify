import { IDocxProcessor } from '@shared/core/interfaces/file-processor.interface';
import { DocumentGenerationResult, ProgressCallback, DocumentData } from '@shared/shared/types';
import { FileProcessingError } from '@shared/shared/errors/app-error';
import * as docxLib from '@shared/lib/docx-processor';

/**
 * DOCX Processor Adapter
 * Wraps existing docx-processor library to implement interface
 */
export class DocxProcessorAdapter implements IDocxProcessor {
  async generateDocuments(
    templatePath: string,
    dataRows: DocumentData[],
    outputDir: string,
    fileNameTemplate: string = 'document_{{index}}.docx',
    onProgress?: ProgressCallback
  ): Promise<DocumentGenerationResult> {
    try {
      // Delegate to existing library implementation
      const result = await docxLib.generateDocuments(
        templatePath,
        dataRows,
        outputDir,
        fileNameTemplate,
        onProgress
      );

      return result;
    } catch (error) {
      throw new FileProcessingError(
        'Failed to generate documents',
        templatePath,
        error instanceof Error ? error : undefined
      );
    }
  }

  async generateDocument(
    templatePath: string,
    data: DocumentData,
    outputPath: string
  ): Promise<void> {
    try {
      const result = await docxLib.generateDocument({
        templatePath,
        data,
        outputPath,
      });

      if (!result.success) {
        throw new Error(result.error || 'Document generation failed');
      }
    } catch (error) {
      throw new FileProcessingError(
        'Failed to generate document',
        templatePath,
        error instanceof Error ? error : undefined
      );
    }
  }

  async extractPlaceholders(templatePath: string): Promise<string[]> {
    try {
      const result = await docxLib.extractPlaceholders(templatePath);

      if (!result.success) {
        throw new Error(result.error || 'Failed to extract placeholders');
      }

      return result.placeholders;
    } catch (error) {
      throw new FileProcessingError(
        'Failed to extract placeholders',
        templatePath,
        error instanceof Error ? error : undefined
      );
    }
  }

  async validateTemplate(templatePath: string): Promise<boolean> {
    try {
      const result = await docxLib.extractPlaceholders(templatePath);
      return result.success;
    } catch (_error) {
      return false;
    }
  }
}
