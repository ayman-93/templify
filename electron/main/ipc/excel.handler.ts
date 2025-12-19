/**
 * Excel IPC Handler
 * Replaces: /api/excel/list, /api/excel/parse, /api/excel/[id]
 *
 * Channels:
 * - excel:list - GET list all Excel files
 * - excel:get - GET Excel file by ID with preview
 * - excel:parse - POST upload and parse Excel file
 * - excel:delete - DELETE Excel file
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import path from 'path';
import { writeFile, mkdir, unlink, stat } from 'fs/promises';
import { existsSync } from 'fs';
import { serializeArray, parseArray } from '../../../shared/shared/utils/sqlite-json';
import { loggers } from '../../../shared/shared/utils/logger';

const logger = loggers.ipc;

// Types for IPC data
interface ParseExcelData {
  fileBuffer: ArrayBuffer;
  fileName: string;
  name?: string;
  sheetIndex?: number;
  headerRowNumber?: number;
  previewOnly?: boolean;
  getPreview?: boolean;
}

/**
 * Register Excel IPC handlers
 */
export function registerExcelHandlers(): void {
  logger.info('Registering Excel handlers...');

  /**
   * excel:list - List all Excel files
   * Replaces: GET /api/excel/list
   */
  ipcMain.handle('excel:list', async () => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const excelFiles = await prisma.excelFile.findMany({
        select: {
          id: true,
          name: true,
          filePath: true,
          originalName: true,
          headerRowNumber: true,
          totalRows: true,
          totalColumns: true,
          columns: true,
          sheetNames: true,
          fileSize: true,
          createdAt: true,
          _count: {
            select: {
              jobs: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      // Parse JSON arrays from SQLite strings
      const parsedExcelFiles = excelFiles.map((file) => ({
        ...file,
        columns: parseArray(file.columns as string),
        sheetNames: parseArray(file.sheetNames as string),
      }));

      return ipcSuccess({
        excelFiles: parsedExcelFiles,
        count: parsedExcelFiles.length,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * excel:get - Get Excel file by ID with preview
   * Replaces: GET /api/excel/[id]
   */
  ipcMain.handle('excel:get', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Excel file ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');
      const { parseExcelFile } = await import('../../../shared/lib/excel-parser');
      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');

      const excelFile = await prisma.excelFile.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          filePath: true,
          originalName: true,
          headerRowNumber: true,
          totalRows: true,
          totalColumns: true,
          columns: true,
          sheetNames: true,
          fileSize: true,
          createdAt: true,
        },
      });

      if (!excelFile) {
        return ipcError(new Error('Excel file not found'));
      }

      const storage = StorageFactory.create();
      let localExcelPath = excelFile.filePath;
      let tempExcelPath: string | null = null;

      // Download from S3 if needed
      if (
        excelFile.filePath.startsWith('s3://') ||
        excelFile.filePath.startsWith('http://') ||
        excelFile.filePath.startsWith('https://')
      ) {
        const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
        const tempDir = path.join(UPLOAD_DIR, 'temp');

        if (!existsSync(tempDir)) {
          await mkdir(tempDir, { recursive: true });
        }

        tempExcelPath = path.join(tempDir, `excel_preview_${Date.now()}.xlsx`);
        const downloadResult = await storage.download(excelFile.filePath, tempExcelPath);

        if (!downloadResult.success || !existsSync(tempExcelPath)) {
          return ipcError(new Error('Failed to download Excel file from storage'));
        }

        localExcelPath = tempExcelPath;
      } else if (!existsSync(excelFile.filePath)) {
        return ipcError(new Error('Excel file not found at local path'));
      }

      // Parse Excel file for preview
      const parseResult = await parseExcelFile(localExcelPath, 0, excelFile.headerRowNumber);

      // Clean up temp file
      if (tempExcelPath && existsSync(tempExcelPath)) {
        await unlink(tempExcelPath).catch(() => {});
      }

      if (!parseResult.success) {
        return ipcError(new Error(`Failed to parse Excel file: ${parseResult.error}`));
      }

      return ipcSuccess({
        id: excelFile.id,
        name: excelFile.name,
        filePath: excelFile.filePath,
        originalName: excelFile.originalName,
        headerRowNumber: excelFile.headerRowNumber,
        columns: parseResult.columns,
        rows: parseResult.rows,
        rowCount: parseResult.rowCount,
        totalRows: excelFile.totalRows,
        totalColumns: excelFile.totalColumns,
        sheetNames: parseArray(excelFile.sheetNames as string),
        fileSize: excelFile.fileSize,
        uploadedAt: excelFile.createdAt,
        message: 'Excel file details retrieved successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * excel:parse - Upload and parse Excel file
   * Replaces: POST /api/excel/parse
   */
  ipcMain.handle('excel:parse', async (_event, data: ParseExcelData) => {
    try {
      const {
        fileBuffer,
        fileName,
        name,
        sheetIndex = 0,
        headerRowNumber = 1,
        previewOnly = false,
        getPreview = false,
      } = data;

      // Validate inputs
      if (!fileBuffer || !fileName) {
        return ipcError(new Error('Excel file is required'));
      }

      const validExtensions = ['.xlsx', '.xls'];
      if (!validExtensions.some((ext) => fileName.toLowerCase().endsWith(ext))) {
        return ipcError(new Error('Only Excel files (.xlsx, .xls) are supported'));
      }

      // Dynamic imports
      const {
        parseExcelFile,
        parseExcelFilePreview,
        getExcelSheets,
        getExcelPreviewRows,
      } = await import('../../../shared/lib/excel-parser');
      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');
      const { prisma } = await import('../../../shared/lib/prisma');

      const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
      const excelDir = path.join(UPLOAD_DIR, 'excel');

      if (!existsSync(excelDir)) {
        await mkdir(excelDir, { recursive: true });
      }

      // Generate unique filename
      const timestamp = Date.now();
      const originalName = fileName.replace(/[^a-z0-9.]/gi, '_').toLowerCase();
      const uniqueFileName = `${timestamp}_${originalName}`;
      const filePath = path.join(excelDir, uniqueFileName);

      // Save file locally
      const buffer = Buffer.from(fileBuffer);
      await writeFile(filePath, buffer);

      // Get sheet names
      const sheetsResult = await getExcelSheets(filePath);
      if (!sheetsResult.success) {
        await unlink(filePath).catch(() => {});
        return ipcError(new Error(`Failed to read sheets: ${sheetsResult.error}`));
      }

      // If getPreview is true, return row preview for header selection
      if (getPreview) {
        const previewResult = await getExcelPreviewRows(filePath, 20, sheetIndex);

        if (!previewResult.success) {
          await unlink(filePath).catch(() => {});
          return ipcError(new Error(`Failed to get preview: ${previewResult.error}`));
        }

        // Upload to storage
        const storage = StorageFactory.create();
        const storageType = storage.getType();
        let finalExcelPath = filePath;

        if (storageType === 's3') {
          const isConnected = await storage.testConnection();
          if (isConnected) {
            const storageKey = `excel/${uniqueFileName}`;
            const uploadResult = await storage.upload({
              localPath: filePath,
              storageKey,
              contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });

            if (uploadResult.success) {
              finalExcelPath = uploadResult.url!;
              await unlink(filePath).catch(() => {});
            }
          }
        }

        return ipcSuccess({
          filePath: finalExcelPath,
          fileName,
          sheets: sheetsResult.sheets,
          previewRows: previewResult.rows,
          message: 'Excel preview retrieved successfully',
        });
      }

      // Parse Excel file with specified header row
      const parseResult = previewOnly
        ? await parseExcelFilePreview(filePath, 5, sheetIndex, headerRowNumber)
        : await parseExcelFile(filePath, sheetIndex, headerRowNumber);

      if (!parseResult.success) {
        await unlink(filePath).catch(() => {});
        return ipcError(new Error(`Failed to parse Excel file: ${parseResult.error}`));
      }

      // Upload to storage
      const storage = StorageFactory.create();
      const storageType = storage.getType();
      let finalExcelPath = filePath;

      if (storageType === 's3') {
        const isConnected = await storage.testConnection();

        if (!isConnected) {
          await unlink(filePath).catch(() => {});
          return ipcError(new Error('S3 storage not available'));
        }

        const storageKey = `excel/${uniqueFileName}`;
        const uploadResult = await storage.upload({
          localPath: filePath,
          storageKey,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });

        if (!uploadResult.success) {
          await unlink(filePath).catch(() => {});
          return ipcError(new Error(`Failed to upload to S3: ${uploadResult.error}`));
        }

        finalExcelPath = uploadResult.url!;
        await unlink(filePath).catch(() => {});
      }

      // Get file size
      let fileSize: number | undefined;
      try {
        if (storageType === 'local' && existsSync(finalExcelPath)) {
          const stats = await stat(finalExcelPath);
          fileSize = stats.size;
        } else if (storageType === 's3') {
          fileSize = buffer.length;
        }
      } catch {
        // Ignore size errors
      }

      // Create Excel file record (serialize arrays for SQLite)
      const excelFile = await prisma.excelFile.create({
        data: {
          name: name || fileName,
          filePath: finalExcelPath,
          originalName: fileName,
          headerRowNumber,
          totalRows: parseResult.rowCount,
          totalColumns: parseResult.columns.length,
          columns: serializeArray(parseResult.columns),
          sheetNames: serializeArray(sheetsResult.sheets || []),
          fileSize,
        },
      });

      return ipcSuccess({
        id: excelFile.id,
        filePath: finalExcelPath,
        fileName,
        sheets: sheetsResult.sheets,
        columns: parseResult.columns,
        rows: parseResult.rows,
        rowCount: parseResult.rowCount,
        previewOnly,
        headerRowNumber,
        message: 'Excel file parsed successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * excel:delete - Delete Excel file
   * Replaces: DELETE /api/excel/[id]
   */
  ipcMain.handle('excel:delete', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Excel file ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');
      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');

      const excelFile = await prisma.excelFile.findUnique({
        where: { id },
        include: {
          _count: {
            select: {
              jobs: true,
            },
          },
        },
      });

      if (!excelFile) {
        return ipcError(new Error('Excel file not found'));
      }

      // Check if file is being used
      if (excelFile._count.jobs > 0) {
        return ipcError(
          new Error(`Cannot delete Excel file that is being used in ${excelFile._count.jobs} job(s)`)
        );
      }

      // Delete from storage
      const storage = StorageFactory.create();
      const deleteResult = await storage.delete(excelFile.filePath);
      if (!deleteResult.success) {
        logger.warn('Failed to delete file from storage', { filePath: excelFile.filePath });
      }

      // Delete from database
      await prisma.excelFile.delete({
        where: { id },
      });

      return ipcSuccess({
        message: 'Excel file deleted successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Excel handlers registered');
}
