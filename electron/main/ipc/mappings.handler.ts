/**
 * Mappings IPC Handler
 * Replaces: /api/mappings and /api/mappings/[id]
 *
 * Channels:
 * - mappings:list - GET list all mappings
 * - mappings:get - GET mapping by ID
 * - mappings:create - POST create new mapping
 * - mappings:update - PATCH update mapping
 * - mappings:delete - DELETE mapping
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { parseArray, parseJson, serializeJson } from '../../../shared/utils/sqlite-json';
import { loggers } from '../../../shared/utils/logger';

const logger = loggers.ipc;

// Types for IPC data
interface CreateMappingData {
  name: string;
  templateId: string;
  mappingConfig: Record<string, string>;
  emailColumn?: string;   // Excel column for email addresses
  phoneColumn?: string;   // Excel column for phone numbers
}

interface UpdateMappingData {
  name?: string;
  mappingConfig?: Record<string, string>;
  excelFilePath?: string;
  emailColumn?: string | null;   // null to clear
  phoneColumn?: string | null;   // null to clear
}

/**
 * Register mapping IPC handlers
 */
export function registerMappingHandlers(): void {
  logger.info('Registering mapping handlers...');

  /**
   * mappings:list - List all mappings, optionally filtered by templateId
   * Replaces: GET /api/mappings
   */
  ipcMain.handle('mappings:list', async (_event, templateId?: string) => {
    try {
      const { prisma } = await import('../../../shared/lib/prisma');

      const where = templateId ? { templateId } : {};

      const mappings = await prisma.mapping.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          template: {
            select: {
              id: true,
              name: true,
              placeholders: true,
            },
          },
        },
      });

      // Parse JSON fields from SQLite strings
      const parsedMappings = mappings.map((m) => ({
        ...m,
        mappingConfig: parseJson<Record<string, string>>(m.mappingConfig as string, {}),
        template: {
          ...m.template,
          placeholders: parseArray(m.template.placeholders as string),
        },
      }));

      return ipcSuccess({ mappings: parsedMappings });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * mappings:get - Get mapping by ID
   * Replaces: GET /api/mappings/[id]
   */
  ipcMain.handle('mappings:get', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Mapping ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const mapping = await prisma.mapping.findUnique({
        where: { id },
        include: {
          template: {
            select: {
              id: true,
              name: true,
              placeholders: true,
              filePath: true,
            },
          },
        },
      });

      if (!mapping) {
        return ipcError(new Error('Mapping not found'));
      }

      // Parse JSON fields from SQLite strings
      const parsedMapping = {
        ...mapping,
        mappingConfig: parseJson<Record<string, string>>(mapping.mappingConfig as string, {}),
        template: {
          ...mapping.template,
          placeholders: parseArray(mapping.template.placeholders as string),
        },
      };

      return ipcSuccess({ mapping: parsedMapping });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * mappings:create - Create new mapping
   * Replaces: POST /api/mappings
   */
  ipcMain.handle('mappings:create', async (_event, data: CreateMappingData) => {
    try {
      const { name, templateId, mappingConfig, emailColumn, phoneColumn } = data;

      // Validate inputs
      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return ipcError(new Error('Mapping name is required'));
      }

      if (!templateId) {
        return ipcError(new Error('Template ID is required'));
      }

      if (!mappingConfig || typeof mappingConfig !== 'object') {
        return ipcError(new Error('Mapping configuration is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      // Verify template exists
      const template = await prisma.template.findUnique({
        where: { id: templateId },
      });

      if (!template) {
        return ipcError(new Error('Template not found'));
      }

      // Validate that all placeholders are mapped
      // Parse placeholders from JSON string (SQLite storage)
      const placeholders = parseArray(template.placeholders as string);
      const mappedPlaceholders = Object.keys(mappingConfig);
      const missingPlaceholders = placeholders.filter(
        (p: string) => !mappedPlaceholders.includes(p)
      );

      if (missingPlaceholders.length > 0) {
        return ipcError(
          new Error(`Missing mappings for placeholders: ${missingPlaceholders.join(', ')}`)
        );
      }

      // Create mapping (serialize mappingConfig for SQLite)
      const mapping = await prisma.mapping.create({
        data: {
          name: name.trim(),
          templateId,
          mappingConfig: serializeJson(mappingConfig),
          emailColumn: emailColumn || null,
          phoneColumn: phoneColumn || null,
        },
        include: {
          template: {
            select: {
              id: true,
              name: true,
              placeholders: true,
            },
          },
        },
      });

      return ipcSuccess({
        mapping,
        message: 'Mapping created successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * mappings:update - Update mapping
   * Replaces: PATCH /api/mappings/[id]
   */
  ipcMain.handle('mappings:update', async (_event, id: string, data: UpdateMappingData) => {
    try {
      if (!id) {
        return ipcError(new Error('Mapping ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      const mapping = await prisma.mapping.update({
        where: { id },
        data: {
          ...(data.name && { name: data.name.trim() }),
          ...(data.mappingConfig && { mappingConfig: serializeJson(data.mappingConfig) }),
          ...(data.excelFilePath !== undefined && { excelFilePath: data.excelFilePath }),
          ...(data.emailColumn !== undefined && { emailColumn: data.emailColumn }),
          ...(data.phoneColumn !== undefined && { phoneColumn: data.phoneColumn }),
        },
        include: {
          template: {
            select: {
              id: true,
              name: true,
              placeholders: true,
            },
          },
        },
      });

      return ipcSuccess({
        mapping,
        message: 'Mapping updated successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * mappings:delete - Delete mapping
   * Replaces: DELETE /api/mappings/[id]
   */
  ipcMain.handle('mappings:delete', async (_event, id: string) => {
    try {
      if (!id) {
        return ipcError(new Error('Mapping ID is required'));
      }

      const { prisma } = await import('../../../shared/lib/prisma');

      await prisma.mapping.delete({
        where: { id },
      });

      return ipcSuccess({
        message: 'Mapping deleted successfully',
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Mapping handlers registered');
}
