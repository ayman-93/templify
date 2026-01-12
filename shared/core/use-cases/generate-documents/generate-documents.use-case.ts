import { GenerateDocumentRequest } from '@shared/validators/generate-document.schema';
import { GenerationJobEntity } from '@shared/core/domain/entities/generation-job.entity';
import { FilePath } from '@shared/core/domain/value-objects/file-path.vo';
import { IStorageProvider } from '@shared/core/interfaces/storage-provider.interface';
import { IJobQueue } from '@shared/core/interfaces/job-queue.interface';
import { IExcelParser } from '@shared/core/interfaces/file-processor.interface';
import { IJobRepository, ITemplateRepository, IMappingRepository } from '@shared/core/interfaces/repository.interface';
import { NotFoundError, ValidationError } from '@shared/errors/app-error';
import { ExcelData, ExcelRow } from '@shared/types';
import { loggers } from '@shared/utils/logger';
import { getStoragePaths } from '@shared/utils/app-paths';
import path from 'path';

const logger = loggers.generation;

/**
 * Generate Documents Use Case
 * Orchestrates the document generation process:
 * 1. Validates inputs
 * 2. Fetches template and mapping
 * 3. Downloads Excel if remote
 * 4. Parses Excel data
 * 5. Creates job entity
 * 6. Queues job for processing
 */
export class GenerateDocumentsUseCase {
  constructor(
    private readonly storage: IStorageProvider,
    private readonly queue: IJobQueue,
    private readonly jobRepository: IJobRepository,
    private readonly templateRepository: ITemplateRepository,
    private readonly mappingRepository: IMappingRepository,
    private readonly excelParser: IExcelParser,
    private readonly uploadDir: string = process.env.UPLOAD_DIR || './uploads'
  ) {}

  async execute(request: GenerateDocumentRequest): Promise<GenerationJobEntity> {
    // 1. Fetch template
    const template = await this.templateRepository.findById(request.templateId);
    if (!template) {
      throw new NotFoundError('Template', request.templateId);
    }

    // 2. Fetch mapping
    const mapping = await this.mappingRepository.findById(request.mappingId);
    if (!mapping) {
      throw new NotFoundError('Mapping', request.mappingId);
    }

    // Validate mapping belongs to template
    if (mapping.templateId !== request.templateId) {
      throw new ValidationError('Mapping does not belong to the specified template');
    }

    // 3. Download Excel file if remote
    const localExcelPath = await this.downloadExcelIfNeeded(request.excelFilePath);

    // 4. Parse Excel data
    const excelData = await this.parseExcelFile(
      localExcelPath,
      request.headerRowNumber
    );

    // 5. Find ExcelFile record if exists
    const { prisma } = await import('@shared/lib/prisma');
    const excelFile = await prisma.excelFile.findFirst({
      where: { filePath: request.excelFilePath },
    });

    // 6. Create generation job entity
    const job = GenerationJobEntity.create({
      templateId: template.id,
      mappingId: mapping.id,
      templatePath: FilePath.create(template.filePath),
      excelData,
      excelFilePath: request.excelFilePath,
      excelFileId: excelFile?.id,
    });

    // 7. Save job to database
    await this.jobRepository.save(job);

    // 8. Queue job for background processing
    if (request.useQueue) {
      await this.queue.add({
        jobId: job.id.value,
        templateId: template.id,
        mappingId: mapping.id,
        templatePath: template.filePath,
        mappingConfig: mapping.mappingConfig,
        excelData,
        outputFormat: request.outputFormat,
      });
    }

    // 9. Clean up temporary Excel file if downloaded
    await this.cleanupTemporaryFile(localExcelPath, request.excelFilePath);

    return job;
  }

  /**
   * Download Excel file if it's a remote URL
   */
  private async downloadExcelIfNeeded(excelFilePath: string): Promise<string> {
    const filePath = FilePath.create(excelFilePath);
    // Dynamic import for Vitest ESM compatibility
    const { existsSync } = await import('fs');

    // If local file, verify it exists and return path
    if (filePath.isLocal()) {
      if (!existsSync(excelFilePath)) {
        throw new NotFoundError('Excel file', excelFilePath);
      }
      return excelFilePath;
    }

    // Download remote file to temp directory (use custom path if configured)
    const tempDir = getStoragePaths().temp;

    // Ensure temp directory exists
    const { mkdir } = await import('fs/promises');
    if (!existsSync(tempDir)) {
      await mkdir(tempDir, { recursive: true });
    }

    const tempPath = path.join(tempDir, `excel_${Date.now()}.xlsx`);

    const result = await this.storage.download(excelFilePath, tempPath);

    if (!result.success) {
      throw new Error(`Failed to download Excel file: ${result.error}`);
    }

    // Verify downloaded file exists
    if (!existsSync(tempPath)) {
      throw new Error('Excel download reported success but file not found');
    }

    return tempPath;
  }

  /**
   * Parse Excel file and extract data
   */
  private async parseExcelFile(
    filePath: string,
    headerRowNumber: number
  ): Promise<ExcelData> {
    const result = await this.excelParser.parse(
      filePath,
      0, // Sheet index
      headerRowNumber
    );

    if (!result.success) {
      throw new ValidationError(`Failed to parse Excel file: ${result.error}`);
    }

    if (result.rowCount === 0) {
      throw new ValidationError('Excel file contains no data rows');
    }

    return {
      columns: result.columns,
      rows: result.rows as ExcelRow[],
      rowCount: result.rowCount,
    };
  }

  /**
   * Clean up temporary files
   */
  private async cleanupTemporaryFile(
    localPath: string,
    originalPath: string
  ): Promise<void> {
    // Only delete if it's a temporary file (not the original)
    if (localPath !== originalPath && localPath.includes('/temp/')) {
      try {
        const { unlink } = await import('fs/promises');
        await unlink(localPath);
      } catch (error) {
        // Log but don't fail - cleanup is non-critical
        logger.warn('Failed to cleanup temp file', { localPath, error });
      }
    }
  }
}
