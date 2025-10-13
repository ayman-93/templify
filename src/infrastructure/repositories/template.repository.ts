import { ITemplateRepository, TemplateEntity } from '@/core/interfaces/repository.interface';
import { prisma } from '@/lib/prisma';
import { DatabaseError } from '@/shared/errors/app-error';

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
          placeholders: template.placeholders,
        },
        update: {
          name: template.name,
          filePath: template.filePath,
          placeholders: template.placeholders,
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

  private toDomain(raw: any): TemplateEntity {
    return {
      id: raw.id,
      name: raw.name,
      filePath: raw.filePath,
      placeholders: raw.placeholders,
    };
  }
}
