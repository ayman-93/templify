import { ITemplateRepository, TemplateEntity } from '@shared/core/interfaces/repository.interface';
import { prisma } from '@shared/lib/prisma';
import { DatabaseError } from '@shared/shared/errors/app-error';
import { serializeArray, parseArray } from '@shared/shared/utils/sqlite-json';
import type { Prisma, Template } from '@prisma/client';

// Helper type to represent Template with parsed placeholders (string[] instead of JSON string)
export type TemplateWithParsedPlaceholders = Omit<Template, 'placeholders'> & {
  placeholders: string[];
};

// Template with stats and parsed placeholders
export type TemplateWithStats = TemplateWithParsedPlaceholders & {
  _count: {
    mappings: number;
    jobs: number;
  };
};

// Template with details and parsed placeholders
export type TemplateWithDetails = TemplateWithParsedPlaceholders & {
  mappings: Prisma.MappingGetPayload<object>[];
  _count: {
    mappings: number;
    jobs: number;
  };
};

/**
 * Template Repository Implementation
 * Handles data access for Templates using Prisma
 */
export class TemplateRepository implements ITemplateRepository {
  async findById(id: string): Promise<TemplateEntity | null> {
    try {
      const template = await prisma.template.findUnique({
        where: { id },
      });

      if (!template) {
        return null;
      }

      return this.toDomain(template);
    } catch (error) {
      throw new DatabaseError(
        'Failed to find template by ID',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findAll(): Promise<TemplateEntity[]> {
    try {
      const templates = await prisma.template.findMany({
        orderBy: { createdAt: 'desc' },
      });

      return templates.map(t => this.toDomain(t));
    } catch (error) {
      throw new DatabaseError(
        'Failed to find templates',
        error instanceof Error ? error : undefined
      );
    }
  }

  async save(template: TemplateEntity): Promise<void> {
    try {
      await prisma.template.upsert({
        where: { id: template.id },
        create: {
          id: template.id,
          name: template.name,
          filePath: template.filePath,
          placeholders: serializeArray(template.placeholders),
        },
        update: {
          name: template.name,
          filePath: template.filePath,
          placeholders: serializeArray(template.placeholders),
        },
      });
    } catch (error) {
      throw new DatabaseError(
        'Failed to save template',
        error instanceof Error ? error : undefined
      );
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await prisma.template.delete({
        where: { id },
      });
    } catch (error) {
      throw new DatabaseError(
        'Failed to delete template',
        error instanceof Error ? error : undefined
      );
    }
  }

  async exists(id: string): Promise<boolean> {
    try {
      const count = await prisma.template.count({
        where: { id },
      });
      return count > 0;
    } catch (error) {
      throw new DatabaseError(
        'Failed to check template existence',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findAllWithStats(): Promise<TemplateWithStats[]> {
    try {
      const templates = await prisma.template.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: {
              mappings: true,
              jobs: true,
            },
          },
        },
      });

      // Parse placeholders JSON string to array for each template
      return templates.map((t) => ({
        ...t,
        placeholders: parseArray(t.placeholders),
      }));
    } catch (error) {
      throw new DatabaseError(
        'Failed to find templates with stats',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findByIdWithDetails(id: string): Promise<TemplateWithDetails | null> {
    try {
      const template = await prisma.template.findUnique({
        where: { id },
        include: {
          mappings: true,
          _count: {
            select: {
              mappings: true,
              jobs: true,
            },
          },
        },
      });

      if (!template) {
        return null;
      }

      // Parse placeholders JSON string to array
      return {
        ...template,
        placeholders: parseArray(template.placeholders),
      };
    } catch (error) {
      throw new DatabaseError(
        'Failed to find template with details',
        error instanceof Error ? error : undefined
      );
    }
  }

  async create(data: {
    name: string;
    description?: string | null;
    filePath: string;
    originalName?: string;
    placeholders: string[];
    fileSize?: number;
  }): Promise<TemplateWithParsedPlaceholders> {
    try {
      const template = await prisma.template.create({
        data: {
          name: data.name,
          description: data.description,
          filePath: data.filePath,
          placeholders: serializeArray(data.placeholders),
        },
      });

      // Parse placeholders JSON string back to array
      return {
        ...template,
        placeholders: parseArray(template.placeholders),
      };
    } catch (error) {
      throw new DatabaseError(
        'Failed to create template',
        error instanceof Error ? error : undefined
      );
    }
  }

  async update(
    id: string,
    data: {
      name?: string;
      description?: string | null;
      placeholders?: string[];
    }
  ): Promise<TemplateWithParsedPlaceholders> {
    try {
      const template = await prisma.template.update({
        where: { id },
        data: {
          name: data.name,
          description: data.description,
          placeholders: data.placeholders ? serializeArray(data.placeholders) : undefined,
        },
      });

      // Parse placeholders JSON string back to array
      return {
        ...template,
        placeholders: parseArray(template.placeholders),
      };
    } catch (error) {
      throw new DatabaseError(
        'Failed to update template',
        error instanceof Error ? error : undefined
      );
    }
  }

  private toDomain(raw: Template): TemplateEntity {
    return {
      id: raw.id,
      name: raw.name,
      filePath: raw.filePath,
      placeholders: parseArray(raw.placeholders),
    };
  }
}
