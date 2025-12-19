import { IJobRepository } from '@shared/core/interfaces/repository.interface';
import { GenerationJobEntity } from '@shared/core/domain/entities/generation-job.entity';
import { FilePath } from '@shared/core/domain/value-objects/file-path.vo';
import { Progress } from '@shared/core/domain/value-objects/progress.vo';
import { JobId } from '@shared/core/domain/value-objects/job-id.vo';
import { prisma } from '@shared/lib/prisma';
import { DatabaseError } from '@shared/shared/errors/app-error';
import { JobStatus, ExcelData } from '@shared/shared/types';
import { serializeArray, parseArray } from '@shared/shared/utils/sqlite-json';
import type { GenerationJob } from '@prisma/client';

/**
 * Job Repository Implementation
 * Handles data access for Generation Jobs using Prisma
 * Maps between domain entities and database models
 */
export class JobRepository implements IJobRepository {
  async findById(id: string): Promise<GenerationJobEntity | null> {
    try {
      const job = await prisma.generationJob.findUnique({
        where: { id },
      });

      if (!job) {
        return null;
      }

      return this.toDomain(job);
    } catch (error) {
      throw new DatabaseError(
        'Failed to find job by ID',
        error instanceof Error ? error : undefined
      );
    }
  }

  async save(job: GenerationJobEntity): Promise<void> {
    try {
      const data = this.toPersistence(job);

      await prisma.generationJob.upsert({
        where: { id: data.id },
        create: data,
        update: {
          status: data.status,
          processedRows: data.processedRows,
          outputFiles: data.outputFiles,
          errorMessage: data.errorMessage,
          completedAt: data.completedAt,
        },
      });
    } catch (error) {
      throw new DatabaseError(
        'Failed to save job',
        error instanceof Error ? error : undefined
      );
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await prisma.generationJob.delete({
        where: { id },
      });
    } catch (error) {
      throw new DatabaseError(
        'Failed to delete job',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findByStatus(status: string): Promise<GenerationJobEntity[]> {
    try {
      const jobs = await prisma.generationJob.findMany({
        where: { status: status as JobStatus },
        orderBy: { createdAt: 'desc' },
      });

      return jobs.map(job => this.toDomain(job));
    } catch (error) {
      throw new DatabaseError(
        'Failed to find jobs by status',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findRecent(limit: number, offset: number): Promise<{ jobs: GenerationJobEntity[]; total: number }> {
    try {
      const [jobs, total] = await Promise.all([
        prisma.generationJob.findMany({
          skip: offset,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.generationJob.count(),
      ]);

      return {
        jobs: jobs.map(job => this.toDomain(job)),
        total,
      };
    } catch (error) {
      throw new DatabaseError(
        'Failed to find recent jobs',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findByTemplateId(templateId: string): Promise<GenerationJobEntity[]> {
    try {
      const jobs = await prisma.generationJob.findMany({
        where: { templateId },
        orderBy: { createdAt: 'desc' },
      });

      return jobs.map(job => this.toDomain(job));
    } catch (error) {
      throw new DatabaseError(
        'Failed to find jobs by template ID',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findByExcelFileId(excelFileId: string): Promise<GenerationJobEntity[]> {
    try {
      const jobs = await prisma.generationJob.findMany({
        where: { excelFileId },
        orderBy: { createdAt: 'desc' },
      });

      return jobs.map(job => this.toDomain(job));
    } catch (error) {
      throw new DatabaseError(
        'Failed to find jobs by excel file ID',
        error instanceof Error ? error : undefined
      );
    }
  }

  async countByStatus(status: string): Promise<number> {
    try {
      return await prisma.generationJob.count({
        where: { status: status as JobStatus },
      });
    } catch (error) {
      throw new DatabaseError(
        'Failed to count jobs by status',
        error instanceof Error ? error : undefined
      );
    }
  }

  async deleteOldCompletedJobs(cutoffDate: Date): Promise<number> {
    try {
      const result = await prisma.generationJob.deleteMany({
        where: {
          OR: [
            { status: 'COMPLETED' },
            { status: 'FAILED' },
          ],
          completedAt: {
            lt: cutoffDate,
          },
        },
      });

      return result.count;
    } catch (error) {
      throw new DatabaseError(
        'Failed to delete old completed jobs',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Map Prisma model to domain entity
   */
  private toDomain(raw: GenerationJob): GenerationJobEntity {
    // Note: ExcelData is not stored in database, would need to be fetched separately
    // For now, create empty ExcelData - this should be improved based on your needs
    const excelData: ExcelData = {
      columns: [],
      rows: [],
      rowCount: raw.totalRows || 0,
    };

    // Get template from database to extract filePath
    // This is a simplified version - in production, you might want to include template in the query
    const templatePath = FilePath.create(raw.excelFilePath); // Simplified

    // Parse outputFiles from JSON string (SQLite stores as String)
    const outputFiles: string[] = parseArray(raw.outputFiles);

    return GenerationJobEntity.fromPersistence({
      id: JobId.create(raw.id),
      templateId: raw.templateId,
      mappingId: raw.mappingId,
      templatePath,
      excelData,
      excelFilePath: raw.excelFilePath,
      excelFileId: raw.excelFileId || undefined,
      status: raw.status as JobStatus,
      progress: Progress.create(
        Math.round((raw.processedRows / raw.totalRows) * 100)
      ),
      totalRows: raw.totalRows,
      processedRows: raw.processedRows,
      outputFiles,
      errorMessage: raw.errorMessage || undefined,
      createdAt: raw.createdAt,
      completedAt: raw.completedAt || undefined,
    });
  }

  /**
   * Map domain entity to Prisma model
   */
  private toPersistence(job: GenerationJobEntity) {
    return {
      id: job.id.value,
      templateId: job.templateId,
      mappingId: job.mappingId,
      excelFilePath: job.excelFilePath,
      excelFileId: job.excelFileId,
      status: job.status,
      totalRows: job.totalRows,
      processedRows: job.processedRows,
      outputFiles: serializeArray(job.outputFiles),
      errorMessage: job.errorMessage,
      createdAt: job.createdAt,
      completedAt: job.completedAt,
    };
  }
}
