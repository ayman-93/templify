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
import { writeFile, unlink } from 'fs/promises';
import { loggers } from '../../../shared/shared/utils/logger';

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

  logger.info('Template handlers registered');
}
