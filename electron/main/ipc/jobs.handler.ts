/**
 * Jobs IPC Handler
 * Replaces: /api/jobs
 *
 * Channels:
 * - jobs:list - GET list all jobs with pagination and filtering
 * - jobs:get - GET job by ID (aliased to generation:status for consistency)
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { loggers } from '../../../shared/shared/utils/logger';

const logger = loggers.ipc;

// Types for IPC data
interface ListJobsOptions {
  page?: number;
  limit?: number;
  status?: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/**
 * Register job IPC handlers
 */
export function registerJobHandlers(): void {
  logger.info('Registering job handlers...');

  /**
   * jobs:list - List all jobs with pagination, filtering, and sorting
   * Replaces: GET /api/jobs
   */
  ipcMain.handle('jobs:list', async (_event, options: ListJobsOptions = {}) => {
    try {
      const {
        page = 1,
        limit = 10,
        status,
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = options;

      const skip = (page - 1) * limit;

      const { prisma } = await import('../../../shared/lib/prisma');

      // Build where clause
      const where = status ? { status } : {};

      // Fetch jobs with pagination
      const [jobs, total] = await Promise.all([
        prisma.generationJob.findMany({
          where,
          skip,
          take: limit,
          orderBy: {
            [sortBy]: sortOrder,
          },
          include: {
            template: {
              select: {
                id: true,
                name: true,
              },
            },
            mapping: {
              select: {
                id: true,
                name: true,
              },
            },
            excelFile: {
              select: {
                id: true,
                name: true,
                originalName: true,
              },
            },
            _count: {
              select: {
                documents: true,
              },
            },
          },
        }),
        prisma.generationJob.count({ where }),
      ]);

      // Calculate success rate for each job
      const jobsWithMetadata = await Promise.all(
        jobs.map(async (job) => {
          // Count successful documents
          const successfulDocs = await prisma.generatedDocument.count({
            where: {
              jobId: job.id,
            },
          });

          // Parse errors from errorMessage
          let errorCount = 0;
          if (job.errorMessage) {
            try {
              const errors = JSON.parse(job.errorMessage);
              errorCount = Array.isArray(errors) ? errors.length : 0;
            } catch {
              // Ignore parse errors
            }
          }

          const totalDocuments = job._count.documents;
          const successRate =
            totalDocuments > 0 ? Math.round((successfulDocs / totalDocuments) * 100) : 0;

          return {
            id: job.id,
            status: job.status,
            createdAt: job.createdAt.toISOString(),
            completedAt: job.completedAt?.toISOString() || null,
            totalRows: job.totalRows,
            processedRows: job.processedRows,
            template: {
              id: job.template.id,
              name: job.template.name,
            },
            excelFile: job.excelFile
              ? {
                  id: job.excelFile.id,
                  name: job.excelFile.name,
                }
              : null,
            mapping: {
              id: job.mapping.id,
              name: job.mapping.name,
            },
            documentCount: totalDocuments,
            successfulDocs,
            errorCount,
            successRate,
          };
        })
      );

      // Calculate pagination metadata
      const totalPages = Math.ceil(total / limit);

      return ipcSuccess({
        jobs: jobsWithMetadata,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * jobs:get - Get job by ID
   * Note: This is provided for API consistency, but generation:status provides more detail
   */
  ipcMain.handle('jobs:get', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const job = await prisma.generationJob.findUnique({
        where: { id: jobId },
        include: {
          template: {
            select: {
              id: true,
              name: true,
            },
          },
          mapping: {
            select: {
              id: true,
              name: true,
            },
          },
          excelFile: {
            select: {
              id: true,
              name: true,
              originalName: true,
            },
          },
          _count: {
            select: {
              documents: true,
            },
          },
        },
      });

      if (!job) {
        return ipcError(new Error('Job not found'));
      }

      // Type assertion for included relations
      const jobWithRelations = job as typeof job & {
        template: { id: string; name: string };
        mapping: { id: string; name: string };
        excelFile: { id: string; name: string; originalName: string } | null;
        _count: { documents: number };
      };

      return ipcSuccess({
        job: {
          id: jobWithRelations.id,
          status: jobWithRelations.status,
          createdAt: jobWithRelations.createdAt.toISOString(),
          completedAt: jobWithRelations.completedAt?.toISOString() || null,
          totalRows: jobWithRelations.totalRows,
          processedRows: jobWithRelations.processedRows,
          template: jobWithRelations.template,
          excelFile: jobWithRelations.excelFile,
          mapping: jobWithRelations.mapping,
          documentCount: jobWithRelations._count.documents,
        },
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Job handlers registered');
}
