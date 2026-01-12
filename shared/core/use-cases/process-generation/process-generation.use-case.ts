import { GenerationJobData, ExcelRow } from '@shared/types';
import { IStorageProvider } from '@shared/core/interfaces/storage-provider.interface';
import { IDocxProcessor, IPdfProcessor } from '@shared/core/interfaces/file-processor.interface';
import { IJobRepository } from '@shared/core/interfaces/repository.interface';
import { FilePath } from '@shared/core/domain/value-objects/file-path.vo';
import { JobId } from '@shared/core/domain/value-objects/job-id.vo';
import { FileProcessingError, StorageError } from '@shared/errors/app-error';
import { serializeJson } from '@shared/utils/sqlite-json';
import { loggers } from '@shared/utils/logger';
import { getStoragePaths } from '@shared/utils/app-paths';
import { existsSync } from 'fs';
import path from 'path';
import fs from 'fs';
import { mapDataToPlaceholders } from '@shared/lib/excel-parser';

const logger = loggers.generation;

/**
 * Process Document Generation Use Case
 * Handles the actual document generation workflow for queued jobs:
 * 1. Download template if remote
 * 2. Generate DOCX documents
 * 3. Convert to PDF
 * 4. Upload to storage
 * 5. Create document records
 * 6. Update job status
 */
export class ProcessDocumentGenerationUseCase {
  constructor(
    private readonly storage: IStorageProvider,
    private readonly docxProcessor: IDocxProcessor,
    private readonly pdfProcessor: IPdfProcessor,
    private readonly jobRepository: IJobRepository,
    private readonly uploadDir: string = process.env.UPLOAD_DIR || './uploads'
  ) {}

  async execute(
    jobData: GenerationJobData,
    options?: {
      onProgress?: (progress: number) => Promise<void>;
    }
  ): Promise<void> {
    const _jobId = JobId.create(jobData.jobId);

    try {
      // 1. Load job entity
      const job = await this.jobRepository.findById(jobData.jobId);
      if (!job) {
        throw new Error(`Job ${jobData.jobId} not found`);
      }

      // 2. Start job processing
      job.start();
      await this.jobRepository.save(job);
      await this.updateProgress(options?.onProgress, 5);

      // 3. Create output directory (use custom path if configured)
      const outputDir = path.join(getStoragePaths().generated, jobData.jobId);
      if (!existsSync(outputDir)) {
        const { mkdir } = await import('fs/promises');
        await mkdir(outputDir, { recursive: true });
      }

      // 4. Download template if remote
      const localTemplatePath = await this.downloadTemplateIfNeeded(
        jobData.templatePath,
        outputDir
      );

      // 5. Map Excel data to template placeholders
      const mappedData = jobData.excelData.rows.map((row) =>
        mapDataToPlaceholders(row, jobData.mappingConfig)
      );

      // 6. Generate DOCX documents with progress (5% → 50%)
      const generationResult = await this.docxProcessor.generateDocuments(
        localTemplatePath,
        mappedData,
        outputDir,
        'document_{{index}}.docx',
        async (current, total) => {
          const progress = Math.round(5 + (45 * current / total));
          await this.updateProgress(options?.onProgress, progress);
        }
      );

      if (!generationResult.success) {
        throw new FileProcessingError(
          'Document generation failed',
          localTemplatePath
        );
      }

      // 7. Convert DOCX to PDF with progress (50% → 70%)
      // Create shouldContinue that checks pause/cancel WITHOUT updating progress
      const { QueueFactory } = await import('@shared/infrastructure/queue/queue-factory');
      const queue = QueueFactory.getInProcessQueue();
      const shouldContinue = queue
        ? async () => { await queue.checkShouldContinue(jobData.jobId); }
        : undefined;

      const conversionResult = await this.pdfProcessor.convertMultiple(
        generationResult.generatedFiles,
        true, // Delete DOCX originals
        async (current, total) => {
          const progress = Math.round(50 + (20 * current / total));
          await this.updateProgress(options?.onProgress, progress);
        },
        shouldContinue
      );

      // Merge conversion errors into generation errors
      if (conversionResult.errors.length > 0) {
        conversionResult.errors.forEach((err) => {
          const rowMatch = path.basename(err.file).match(/\d+/);
          const rowNumber = rowMatch ? parseInt(rowMatch[0]) : 0;
          generationResult.errors.push({
            row: rowNumber,
            error: `PDF conversion failed: ${err.error}`,
          });
        });
      }

      const generatedPdfFiles = conversionResult.convertedFiles;

      // 8. Capture file sizes
      const fileSizes = this.captureFileSizes(generatedPdfFiles);

      // 9. Upload files to storage (70% → 90%)
      const uploadedUrls = await this.uploadGeneratedFiles(
        generatedPdfFiles,
        jobData.jobId
      );
      await this.updateProgress(options?.onProgress, 90);

      // 10. Create document records in database
      await this.createDocumentRecords(
        jobData.jobId,
        generatedPdfFiles,
        uploadedUrls,
        fileSizes,
        jobData.excelData.rows
      );

      // 11. Cleanup local files if uploaded to S3
      if (this.storage.getType() === 's3' && uploadedUrls.length > 0) {
        await this.cleanupLocalFiles(outputDir, generatedPdfFiles, localTemplatePath);
      }

      // 12. Mark job as completed or failed based on outputs
      const hasSuccessfulOutputs = generatedPdfFiles.length > 0;

      if (hasSuccessfulOutputs) {
        // Job succeeded - some documents were generated
        job.complete(uploadedUrls.length > 0 ? uploadedUrls : generatedPdfFiles);
      } else {
        // Job failed - no documents were generated
        job.fail(generationResult.errors.length > 0
          ? JSON.stringify(generationResult.errors)
          : 'No documents were generated');
      }

      await this.jobRepository.save(job);
      await this.updateProgress(options?.onProgress, 100);

    } catch (error) {
      // Don't mark job as failed here - let the queue handle retries
      // Job will be marked as FAILED by the worker when all retries are exhausted
      logger.error('Job processing error, will be retried by queue', {
        jobId: jobData.jobId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Download template if remote
   */
  private async downloadTemplateIfNeeded(
    templatePath: string,
    outputDir: string
  ): Promise<string> {
    const filePath = FilePath.create(templatePath);

    if (filePath.isLocal()) {
      if (!existsSync(templatePath)) {
        throw new FileProcessingError('Template file not found', templatePath);
      }
      return templatePath;
    }

    // Download to output directory
    const tempPath = path.join(outputDir, 'template.docx');
    const result = await this.storage.download(templatePath, tempPath);

    if (!result.success) {
      throw new StorageError(
        `Failed to download template: ${result.error}`,
        'download'
      );
    }

    if (!existsSync(tempPath)) {
      throw new Error('Template download reported success but file not found');
    }

    return tempPath;
  }

  /**
   * Capture file sizes for database records
   */
  private captureFileSizes(filePaths: string[]): Map<string, number> {
    const fileSizes = new Map<string, number>();
    filePaths.forEach((filePath) => {
      if (existsSync(filePath)) {
        try {
          fileSizes.set(filePath, fs.statSync(filePath).size);
        } catch (error) {
          logger.warn('Failed to get file size', { filePath, error });
        }
      }
    });
    return fileSizes;
  }

  /**
   * Upload generated files to storage
   */
  private async uploadGeneratedFiles(
    filePaths: string[],
    jobId: string
  ): Promise<string[]> {
    const filesToUpload = filePaths.map((filePath) => ({
      localPath: filePath,
      storageKey: `generated/${jobId}/${path.basename(filePath)}`,
      contentType: 'application/pdf',
    }));

    const results = await this.storage.uploadMultiple(filesToUpload);

    return results
      .filter((r) => r.success)
      .map((r) => r.url || r.key || '');
  }

  /**
   * Create document records in database
   */
  private async createDocumentRecords(
    jobId: string,
    filePaths: string[],
    uploadedUrls: string[],
    fileSizes: Map<string, number>,
    excelRows: ExcelRow[]
  ): Promise<void> {
    const { prisma } = await import('@shared/lib/prisma');

    const documentRecords = filePaths.map((filePath, index) => ({
      jobId,
      rowIndex: index + 1,
      fileName: path.basename(filePath),
      filePath: uploadedUrls[index] || filePath,
      fileSize: fileSizes.get(filePath) || null,
      // Serialize rowData for SQLite (stored as JSON string)
      rowData: serializeJson(excelRows[index]),
    }));

    await prisma.generatedDocument.createMany({
      data: documentRecords,
    });
  }

  /**
   * Cleanup local files after successful S3 upload
   */
  private async cleanupLocalFiles(
    outputDir: string,
    generatedFiles: string[],
    templatePath: string
  ): Promise<void> {
    try {
      const { unlink, rm } = await import('fs/promises');

      // Delete generated PDFs
      for (const file of generatedFiles) {
        await unlink(file).catch(() => {});
      }

      // Delete downloaded template if in output dir
      if (templatePath.includes(outputDir) && existsSync(templatePath)) {
        await unlink(templatePath).catch(() => {});
      }

      // Delete entire job directory
      await rm(outputDir, { recursive: true, force: true }).catch(() => {});
    } catch (error) {
      logger.warn('Cleanup error (non-fatal)', { error });
    }
  }

  /**
   * Update progress helper
   */
  private async updateProgress(
    callback: ((progress: number) => Promise<void>) | undefined,
    progress: number
  ): Promise<void> {
    if (callback) {
      await callback(progress);
    }
  }
}
