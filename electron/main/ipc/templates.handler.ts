/**
 * Templates IPC Handler
 * Replaces: /api/templates and /api/templates/[id]
 *
 * Channels:
 * - templates:list - GET list all templates
 * - templates:get - GET template by ID
 * - templates:upload - POST upload new template
 * - templates:update - PATCH update template
 * - templates:delete - DELETE template
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import path from 'path';
import os from 'os';
import { existsSync } from 'fs';
import { writeFile, unlink, mkdir, readFile, rm } from 'fs/promises';
import { loggers } from '../../../shared/utils/logger';
import { getStoragePaths } from '../../../shared/utils/app-paths';

const logger = loggers.ipc;

// Types for IPC data
interface UploadTemplateData {
  name: string;
  description?: string;
  fileBuffer: ArrayBuffer;
  fileName: string;
}

interface UpdateTemplateData {
  name?: string;
  description?: string;
}

/**
 * Register template IPC handlers
 */
export function registerTemplateHandlers(): void {
  logger.info('Registering template handlers...');

  /**
   * templates:list - List all templates with stats
   * Replaces: GET /api/templates
   */
  ipcMain.handle('templates:list', async () => {
    try {
      // Dynamic import to avoid loading at startup
      const { TemplateRepository } = await import('../../../shared/infrastructure/repositories/template.repository');

      const repository = new TemplateRepository();
      const templates = await repository.findAllWithStats();

      return ipcSuccess({ templates });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * templates:get - Get template by ID with details
   * Replaces: GET /api/templates/[id]
   */
  ipcMain.handle('templates:get', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      const { TemplateRepository } = await import('../../../shared/infrastructure/repositories/template.repository');

      const repository = new TemplateRepository();
      const template = await repository.findByIdWithDetails(id);

      if (!template) {
        return ipcError(new Error('Template not found'));
      }

      return ipcSuccess({ template });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * templates:upload - Upload new template
   * Replaces: POST /api/templates
   */
  ipcMain.handle('templates:upload', async (_event, data: UploadTemplateData) => {
    try {
      const { name, description, fileBuffer, fileName } = data;

      // Validate inputs
      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return ipcError(new Error('Template name is required'));
      }

      if (!fileBuffer || !fileName) {
        return ipcError(new Error('Template file is required'));
      }

      if (!fileName.toLowerCase().endsWith('.docx')) {
        return ipcError(new Error('Only .docx files are supported'));
      }

      // Dynamic imports
      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');
      const { DocxProcessorAdapter } = await import('../../../shared/infrastructure/file-processors/docx-processor.adapter');
      const { TemplateRepository } = await import('../../../shared/infrastructure/repositories/template.repository');

      const storage = StorageFactory.create();
      const docxProcessor = new DocxProcessorAdapter();
      const repository = new TemplateRepository();

      // Generate unique filename
      const timestamp = Date.now();
      const sanitizedName = name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
      const uniqueFileName = `${sanitizedName}_${timestamp}.docx`;

      // Save to temp location for processing
      const buffer = Buffer.from(fileBuffer);
      const tempPath = path.join(os.tmpdir(), `template_${timestamp}.docx`);
      await writeFile(tempPath, buffer);

      try {
        // Extract placeholders
        const placeholders = await docxProcessor.extractPlaceholders(tempPath);

        // Upload to storage
        const storageKey = `templates/${uniqueFileName}`;
        const uploadResult = await storage.upload({
          localPath: tempPath,
          storageKey,
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

        if (!uploadResult.success) {
          throw new Error(uploadResult.error || 'Failed to upload template');
        }

        // Create template record
        const template = await repository.create({
          name: name.trim(),
          description: description?.trim() || null,
          filePath: uploadResult.url!,
          placeholders,
        });

        return ipcSuccess({
          template,
          message: 'Template uploaded successfully',
        });
      } finally {
        // Clean up temp file
        await unlink(tempPath).catch(() => {});
      }
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * templates:update - Update template metadata
   * Replaces: PATCH /api/templates/[id]
   */
  ipcMain.handle('templates:update', async (_event, id: string, data: UpdateTemplateData) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      const { TemplateRepository } = await import('../../../shared/infrastructure/repositories/template.repository');

      const repository = new TemplateRepository();
      const template = await repository.update(id, {
        ...(data.name && { name: data.name.trim() }),
        ...(data.description !== undefined && { description: data.description?.trim() || null }),
      });

      return ipcSuccess({
        template,
        message: 'Template updated successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * templates:delete - Delete template
   * Replaces: DELETE /api/templates/[id]
   */
  ipcMain.handle('templates:delete', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');
      const { TemplateRepository } = await import('../../../shared/infrastructure/repositories/template.repository');

      const repository = new TemplateRepository();
      const storage = StorageFactory.create();

      // Find template
      const template = await repository.findById(id);
      if (!template) {
        return ipcError(new Error('Template not found'));
      }

      // Delete file from storage
      const deleteResult = await storage.delete(template.filePath);
      if (!deleteResult.success) {
        logger.warn('Failed to delete template file', { filePath: template.filePath });
        // Continue even if file deletion fails
      }

      // Delete from database
      await repository.delete(id);

      return ipcSuccess({
        message: 'Template deleted successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * templates:previewTemplate - Preview template as PDF
   * Converts DOCX to PDF on-the-fly for preview
   */
  ipcMain.handle('templates:previewTemplate', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Template ID is required'));
      }

      // Dynamic imports
      const { TemplateRepository } = await import('../../../shared/infrastructure/repositories/template.repository');
      const { StorageFactory } = await import('../../../shared/infrastructure/storage/storage-factory');
      const { PdfProcessorAdapter } = await import('../../../shared/infrastructure/file-processors/pdf-processor.adapter');
      const { getActiveConverter } = await import('../services/converter.service');

      // 1. Find template
      const repository = new TemplateRepository();
      const template = await repository.findById(id);
      if (!template) {
        return ipcError(new Error('Template not found'));
      }

      // 2. Check if converter is available
      const converter = getActiveConverter();
      if (!converter.available) {
        return ipcError(new Error('No PDF converter available. Please install Microsoft Word or LibreOffice.'));
      }

      const storage = StorageFactory.create();
      const storageType = storage.getType();
      const tempDir = path.join(getStoragePaths().temp, `preview_${id}_${Date.now()}`);

      let localDocxPath = template.filePath;
      let needsCleanup = false;
      let pdfPath: string | null = null;

      try {
        // 3. Download from S3 if needed
        if (storageType === 's3' || template.filePath.startsWith('http')) {
          if (!existsSync(tempDir)) {
            await mkdir(tempDir, { recursive: true });
          }

          const docxFileName = path.basename(template.filePath.replace(/\?.*$/, ''));
          localDocxPath = path.join(tempDir, docxFileName);

          const downloadResult = await storage.download(template.filePath, localDocxPath);
          if (!downloadResult.success || !existsSync(localDocxPath)) {
            return ipcError(new Error('Failed to download template file'));
          }
          needsCleanup = true;
        }

        // Verify file exists
        if (!existsSync(localDocxPath)) {
          return ipcError(new Error('Template file not found'));
        }

        // 4. Convert DOCX to PDF
        const pdfProcessor = new PdfProcessorAdapter({
          preferredConverter: converter.type === 'word' ? 'word' : 'libreoffice',
          wordPath: converter.type === 'word' ? converter.path : null,
        });

        // Create temp directory for PDF output if it doesn't exist
        const pdfTempDir = needsCleanup ? tempDir : path.join(os.tmpdir(), `template_preview_${id}_${Date.now()}`);
        if (!existsSync(pdfTempDir)) {
          await mkdir(pdfTempDir, { recursive: true });
        }

        const pdfFileName = path.basename(localDocxPath).replace(/\.docx$/i, '.pdf');
        pdfPath = path.join(pdfTempDir, pdfFileName);

        const outputPath = await pdfProcessor.convert(localDocxPath, pdfPath, false);

        // 5. Read PDF into buffer
        const pdfBuffer = await readFile(outputPath);

        // 6. Clean up temp files
        await unlink(outputPath).catch(() => {});
        if (needsCleanup && existsSync(tempDir)) {
          await rm(tempDir, { recursive: true, force: true }).catch(() => {});
        } else if (!needsCleanup && pdfTempDir !== tempDir && existsSync(pdfTempDir)) {
          await rm(pdfTempDir, { recursive: true, force: true }).catch(() => {});
        }

        return ipcSuccess({
          buffer: pdfBuffer.buffer,
          fileName: `${template.name}_preview.pdf`,
          contentType: 'application/pdf',
        });
      } catch (conversionError) {
        // Clean up on error
        if (needsCleanup && existsSync(tempDir)) {
          await rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
        logger.error('Template preview conversion failed', { error: conversionError, templateId: id });
        throw conversionError;
      }
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Template handlers registered');
}
