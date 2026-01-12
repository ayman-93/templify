/**
 * Generation IPC Handler
 * Replaces: /api/generate and /api/generate/[jobId]/*
 *
 * Channels:
 * - generation:start - POST start document generation job
 * - generation:status - GET job status with details
 * - generation:progress - GET real-time job progress
 * - generation:cancel - POST cancel running job
 * - generation:download - GET download all documents as ZIP
 * - generation:downloadDocument - GET download individual document
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { sendToRenderer } from '../window';
import path from 'path';
import { existsSync, statSync, createWriteStream } from 'fs';
import { mkdir, unlink, rm, readFile } from 'fs/promises';
import archiver from 'archiver';
import { parseArray } from '../../../shared/utils/sqlite-json';
import { QueueFactory } from '../../../shared/infrastructure/queue/queue-factory';
import { initializeInProcessQueue, setConverterConfig } from '../../../shared/workers/in-process-worker';
import { getActiveConverter } from '../services/converter.service';
import { loggers } from '../../../shared/utils/logger';
import { getStoragePaths } from '../../../shared/utils/app-paths';

const logger = loggers.generation;

// Types for IPC data
interface GenerateDocumentsData {
  templateId: string;
  mappingId: string;
  excelFileId: string;
  outputFormat?: 'docx' | 'pdf';
  useQueue?: boolean;
}

// Types for included relations (used by generation:status handler)
interface _JobWithRelations {
  id: string;
  status: string;
  createdAt: Date;
  completedAt: Date | null;
  totalRows: number;
  processedRows: number;
  errorMessage: string | null;
  outputFiles: unknown;
  template: { id: string; name: string };
  mapping: { id: string; name: string };
  excelFile: { id: string; name: string; originalName: string } | null;
  _count: { documents: number };
  documents: Array<{
    id: string;
    rowIndex: number;
    fileName: string;
    fileSize: number | null;
    generatedAt: Date;
  }>;
}

/**
 * Register generation IPC handlers
 */
export function registerGenerationHandlers(): void {
  logger.info('Registering generation handlers...');

  // Initialize in-process queue for Electron desktop
  if (!QueueFactory.isInitialized()) {
    // Detect and configure PDF converter (Word preferred, LibreOffice fallback)
    const converter = getActiveConverter();
    setConverterConfig({
      preferredConverter: converter.type === 'word' ? 'word' : 'libreoffice',
      wordPath: converter.type === 'word' ? converter.path : null,
    });
    logger.info('PDF converter configured', { type: converter.type, name: converter.name });

    initializeInProcessQueue();
  }

  /**
   * generation:start - Start document generation job
   * Replaces: POST /api/generate
   */
  ipcMain.handle('generation:start', async (_event, data: GenerateDocumentsData) => {
    try {
      const { templateId, mappingId, excelFileId, outputFormat = 'docx', useQueue = true } = data;

      // Validate inputs
      if (!templateId) {
        return ipcError(new Error('Template ID is required'));
      }
      if (!mappingId) {
        return ipcError(new Error('Mapping ID is required'));
      }
      if (!excelFileId) {
        return ipcError(new Error('Excel file ID is required'));
      }

      // Dynamic imports
      const { prisma } = await import('../../../shared/lib/prisma');
      const { GenerateDocumentsUseCase } = await import(
        '../../../shared/core/use-cases/generate-documents/generate-documents.use-case'
      );
      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');
      const { JobRepository } = await import('../../../shared/infrastructure/repositories/job.repository');
      const { TemplateRepository } = await import('../../../shared/infrastructure/repositories/template.repository');
      const { MappingRepository } = await import('../../../shared/infrastructure/repositories/mapping.repository');
      const { ExcelParserAdapter } = await import('../../../shared/infrastructure/file-processors/excel-parser.adapter');

      // Look up Excel file to get filePath and headerRowNumber
      const excelFile = await prisma.excelFile.findUnique({
        where: { id: excelFileId },
        select: { filePath: true, headerRowNumber: true },
      });

      if (!excelFile) {
        return ipcError(new Error('Excel file not found'));
      }

      // Create use case with dependencies (using in-process queue)
      const queue = QueueFactory.getQueue();
      if (!queue) {
        return ipcError(new Error('Queue not initialized'));
      }

      const useCase = new GenerateDocumentsUseCase(
        StorageFactory.create(),
        queue,
        new JobRepository(),
        new TemplateRepository(),
        new MappingRepository(),
        new ExcelParserAdapter()
      );

      // Execute business logic with correct schema fields
      const job = await useCase.execute({
        templateId,
        mappingId,
        excelFilePath: excelFile.filePath,
        headerRowNumber: excelFile.headerRowNumber,
        outputFormat,
        useQueue,
      });

      return ipcSuccess({
        jobId: job.id.value,
        status: job.status,
        totalRows: job.totalRows,
        message: 'Job queued for background processing',
        usePolling: useQueue,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * generation:status - Get job status with details
   * Replaces: GET /api/generate/[jobId]
   */
  ipcMain.handle('generation:status', async (_event, jobId: string) => {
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
              mappingConfig: true,
              emailColumn: true,
            },
          },
          excelFile: {
            select: {
              id: true,
              name: true,
              originalName: true,
            },
          },
          documents: {
            orderBy: { rowIndex: 'asc' },
            select: {
              id: true,
              rowIndex: true,
              fileName: true,
              fileSize: true,
              generatedAt: true,
              rowData: true,
            },
          },
        },
      });

      if (!job) {
        return ipcError(new Error('Job not found'));
      }

      // Fetch notification logs to determine which documents were sent via email/whatsapp
      const notificationLogs = await prisma.notificationLog.findMany({
        where: { jobId },
        select: { rowIndex: true, channelType: true, status: true },
      });

      // Build a map: rowIndex -> { emailSent, whatsappSent }
      const sendStatusMap = new Map<number, { emailSent: boolean; whatsappSent: boolean }>();
      for (const log of notificationLogs) {
        if (log.status !== 'SENT') continue; // Only count successful sends

        const existing = sendStatusMap.get(log.rowIndex) || { emailSent: false, whatsappSent: false };
        if (log.channelType === 'EMAIL') existing.emailSent = true;
        if (log.channelType === 'WHATSAPP') existing.whatsappSent = true;
        sendStatusMap.set(log.rowIndex, existing);
      }

      // Count successful documents
      const successfulDocs = job.documents.length;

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

      const totalDocuments = successfulDocs;
      const successRate = totalDocuments > 0 ? Math.round((successfulDocs / totalDocuments) * 100) : 0;

      return ipcSuccess({
        job: {
          id: job.id,
          status: job.status,
          createdAt: job.createdAt.toISOString(),
          completedAt: job.completedAt?.toISOString() || null,
          totalRows: job.totalRows,
          processedRows: job.processedRows,
          template: job.template,
          excelFile: job.excelFile,
          mapping: job.mapping,
          documentCount: totalDocuments,
          successfulDocs,
          errorCount,
          successRate,
          documents: job.documents.map((doc) => {
            // Parse rowData JSON if it's a string
            let parsedRowData: Record<string, unknown> = {};
            if (doc.rowData) {
              try {
                parsedRowData = typeof doc.rowData === 'string'
                  ? JSON.parse(doc.rowData)
                  : doc.rowData as Record<string, unknown>;
              } catch {
                // Ignore parse errors
              }
            }
            const sendStatus = sendStatusMap.get(doc.rowIndex);
            return {
              id: doc.id,
              rowIndex: doc.rowIndex,
              fileName: doc.fileName,
              fileSize: doc.fileSize,
              generatedAt: doc.generatedAt.toISOString(),
              rowData: parsedRowData,
              emailSent: sendStatus?.emailSent || false,
              whatsappSent: sendStatus?.whatsappSent || false,
            };
          }),
        },
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * generation:progress - Get real-time job progress
   * Replaces: GET /api/generate/[jobId]/progress
   */
  ipcMain.handle('generation:progress', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const dbJob = await prisma.generationJob.findUnique({
        where: { id: jobId },
        select: {
          id: true,
          status: true,
          totalRows: true,
          processedRows: true,
          errorMessage: true,
          createdAt: true,
          completedAt: true,
        },
      });

      if (!dbJob) {
        return ipcError(new Error('Job not found'));
      }

      // Try to get queue job status (using QueueFactory)
      const queue = QueueFactory.getQueue();
      const queueJob = queue ? await queue.getStatus(jobId) : null;

      // Calculate progress percentage
      let progressPercentage = 0;
      if (dbJob.totalRows > 0) {
        progressPercentage = Math.round((dbJob.processedRows / dbJob.totalRows) * 100);
      }

      // Use queue progress if available
      if (queueJob && queueJob.progress) {
        progressPercentage = queueJob.progress;
      }

      // Send progress event to renderer
      sendToRenderer('generation:progress', {
        jobId: dbJob.id,
        progress: progressPercentage,
        status: dbJob.status,
      });

      return ipcSuccess({
        jobId: dbJob.id,
        status: dbJob.status,
        progress: progressPercentage,
        totalRows: dbJob.totalRows,
        processedRows: dbJob.processedRows,
        errorMessage: dbJob.errorMessage,
        createdAt: dbJob.createdAt,
        completedAt: dbJob.completedAt,
        isComplete:
          dbJob.status === 'COMPLETED' || dbJob.status === 'FAILED' || dbJob.status === 'CANCELLED',
        queueState: queueJob?.state || null,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * generation:cancel - Cancel running job
   * Cancels in queue first, then updates database
   */
  ipcMain.handle('generation:cancel', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');
      const { QueueFactory } = await import('../../../shared/infrastructure/queue/queue-factory');

      // Cancel job in queue first (stops processing)
      const queue = QueueFactory.getInProcessQueue();
      if (queue) {
        queue.cancelJob(jobId);
      }

      // Update job status to CANCELLED
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          status: 'CANCELLED',
          completedAt: new Date(),
        },
      });

      logger.info('Job cancelled successfully', { jobId });
      return ipcSuccess({
        message: 'Job cancelled successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * generation:pause - Pause a running job
   */
  ipcMain.handle('generation:pause', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');
      const { QueueFactory } = await import('../../../shared/infrastructure/queue/queue-factory');

      // Pause job in queue
      const queue = QueueFactory.getInProcessQueue();
      if (queue) {
        queue.pauseJob(jobId);
      }

      // Update job status to PAUSED
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          status: 'PAUSED',
        },
      });

      logger.info('Job paused successfully', { jobId });
      return ipcSuccess({
        message: 'Job paused successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * generation:resume - Resume a paused job
   */
  ipcMain.handle('generation:resume', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');
      const { QueueFactory } = await import('../../../shared/infrastructure/queue/queue-factory');

      // Resume job in queue
      const queue = QueueFactory.getInProcessQueue();
      if (queue) {
        queue.resumeJob(jobId);
      }

      // Update job status back to PROCESSING
      await prisma.generationJob.update({
        where: { id: jobId },
        data: {
          status: 'PROCESSING',
        },
      });

      logger.info('Job resumed successfully', { jobId });
      return ipcSuccess({
        message: 'Job resumed successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * generation:download - Download all documents as ZIP
   * Replaces: GET /api/generate/[jobId]/download
   */
  ipcMain.handle('generation:download', async (_event, jobId: string) => {
    try {
      if (!jobId) {
        return ipcError(new Error('Job ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');
      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');

      const job = await prisma.generationJob.findUnique({
        where: { id: jobId },
        include: {
          template: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!job) {
        return ipcError(new Error('Job not found'));
      }

      if (job.status !== 'COMPLETED') {
        return ipcError(new Error('Job is not completed yet'));
      }

      // Parse outputFiles from JSON string (SQLite stores as String)
      const outputFiles = parseArray(job.outputFiles as string);

      if (!outputFiles || outputFiles.length === 0) {
        return ipcError(new Error('No files generated'));
      }

      const storage = StorageFactory.create();
      const storageType = storage.getType();
      const localFilePaths: string[] = [];
      const paths = getStoragePaths();
      const tempDir = path.join(paths.temp, `download_${job.id}`);

      try {
        // Download S3 files to temporary directory if needed
        if (storageType === 's3') {
          if (!existsSync(tempDir)) {
            await mkdir(tempDir, { recursive: true });
          }

          for (const s3Url of outputFiles) {
            const fileName = path.basename(s3Url.replace(/\?.*$/, ''));
            const localPath = path.join(tempDir, fileName);

            const downloadResult = await storage.download(s3Url, localPath);

            if (downloadResult.success && existsSync(localPath)) {
              localFilePaths.push(localPath);
            }
          }

          if (localFilePaths.length === 0) {
            return ipcError(new Error('Failed to download files from storage'));
          }
        } else {
          // Local storage - verify files exist
          for (const filePath of outputFiles) {
            if (existsSync(filePath)) {
              localFilePaths.push(filePath);
            }
          }

          if (localFilePaths.length === 0) {
            return ipcError(new Error('No files found in local storage'));
          }
        }

        // Create ZIP file
        const zipFileName = `${job.template.name.replace(/[^a-z0-9]/gi, '_')}_${job.id}.zip`;
        const zipPath = path.join(paths.temp, zipFileName);

        await new Promise<void>((resolve, reject) => {
          const output = createWriteStream(zipPath);
          const archive = archiver('zip', { zlib: { level: 9 } });

          output.on('close', () => resolve());
          archive.on('error', (err: Error) => reject(err));

          archive.pipe(output);

          for (const filePath of localFilePaths) {
            const fileName = path.basename(filePath);
            archive.file(filePath, { name: fileName });
          }

          archive.finalize();
        });

        // Read ZIP file and return as buffer
        const zipBuffer = await readFile(zipPath);

        // Clean up
        await unlink(zipPath).catch(() => {});
        if (storageType === 's3' && existsSync(tempDir)) {
          await rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }

        return ipcSuccess({
          fileName: zipFileName,
          buffer: zipBuffer.buffer,
          contentType: 'application/zip',
        });
      } catch (error) {
        // Clean up on error
        if (storageType === 's3' && existsSync(tempDir)) {
          await rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
        throw error;
      }
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * generation:downloadDocument - Download individual document
   * Replaces: GET /api/generate/[jobId]/documents/[documentId]
   */
  ipcMain.handle(
    'generation:downloadDocument',
    async (_event, jobId: string, documentId: string) => {
      try {
        if (!jobId || !documentId) {
          return ipcError(new Error('Job ID and Document ID are required'));
        }

        const { prisma } = await import('../../../shared/lib/prisma');
        const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');

        const document = await prisma.generatedDocument.findFirst({
          where: {
            id: documentId,
            jobId: jobId,
          },
        });

        if (!document) {
          return ipcError(new Error('Document not found'));
        }

        const storage = StorageFactory.create();
        const storageType = storage.getType();
        let localFilePath = document.filePath;
        let tempFilePath: string | null = null;

        // Download from S3 if needed
        if (storageType === 's3' || document.filePath.startsWith('http')) {
          const tempDir = path.join(getStoragePaths().temp, `download_${documentId}`);

          if (!existsSync(tempDir)) {
            await mkdir(tempDir, { recursive: true });
          }

          tempFilePath = path.join(tempDir, document.fileName);

          const downloadResult = await storage.download(document.filePath, tempFilePath);

          if (!downloadResult.success || !existsSync(tempFilePath)) {
            return ipcError(new Error('Failed to download document from storage'));
          }

          localFilePath = tempFilePath;
        }

        // Verify local file exists
        if (!existsSync(localFilePath)) {
          return ipcError(new Error('Document file not found'));
        }

        // Read file and return as buffer
        const fileBuffer = await readFile(localFilePath);
        const stats = statSync(localFilePath);

        // Clean up temp file
        if (tempFilePath && existsSync(tempFilePath)) {
          const tempDir = path.dirname(tempFilePath);
          await rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }

        // Determine content type
        const contentType = document.fileName.endsWith('.pdf')
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

        return ipcSuccess({
          fileName: document.fileName,
          buffer: fileBuffer.buffer,
          contentType,
          fileSize: stats.size,
        });
      } catch (error) {
        return ipcError(error);
      }
    }
  );

  logger.info('Generation handlers registered');
}
