import { IMappingRepository, MappingEntity } from '@shared/core/interfaces/repository.interface';
import { prisma } from '@shared/lib/prisma';
import { DatabaseError } from '@shared/shared/errors/app-error';
import { serializeJson, parseJson } from '@shared/shared/utils/sqlite-json';
import type { Mapping } from '@prisma/client';

/**
 * Mapping Repository Implementation
 * Handles data access for Mappings using Prisma
 */
export class MappingRepository implements IMappingRepository {
  async findById(id: string): Promise<MappingEntity | null> {
    try {
      const mapping = await prisma.mapping.findUnique({
        where: { id },
      });

      if (!mapping) {
        return null;
      }

      return this.toDomain(mapping);
    } catch (error) {
      throw new DatabaseError(
        'Failed to find mapping by ID',
        error instanceof Error ? error : undefined
      );
    }
  }

  async findByTemplateId(templateId: string): Promise<MappingEntity[]> {
    try {
      const mappings = await prisma.mapping.findMany({
        where: { templateId },
        orderBy: { createdAt: 'desc' },
      });

      return mappings.map(m => this.toDomain(m));
    } catch (error) {
      throw new DatabaseError(
        'Failed to find mappings by template ID',
        error instanceof Error ? error : undefined
      );
    }
  }

  async save(mapping: MappingEntity): Promise<void> {
    try {
      // Serialize mappingConfig for SQLite (stored as JSON string)
      const serializedConfig = serializeJson(mapping.mappingConfig);

      await prisma.mapping.upsert({
        where: { id: mapping.id },
        create: {
          id: mapping.id,
          name: mapping.name,
          templateId: mapping.templateId,
          mappingConfig: serializedConfig,
        },
        update: {
          name: mapping.name,
          mappingConfig: serializedConfig,
        },
      });
    } catch (error) {
      throw new DatabaseError(
        'Failed to save mapping',
        error instanceof Error ? error : undefined
      );
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await prisma.mapping.delete({
        where: { id },
      });
    } catch (error) {
      throw new DatabaseError(
        'Failed to delete mapping',
        error instanceof Error ? error : undefined
      );
    }
  }

  private toDomain(raw: Mapping): MappingEntity {
    return {
      id: raw.id,
      name: raw.name,
      templateId: raw.templateId,
      // Parse mappingConfig from JSON string (SQLite storage)
      mappingConfig: parseJson<Record<string, string>>(raw.mappingConfig, {}),
    };
  }
}
