import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/shared/errors/api-error-handler';
import { TemplateRepository } from '@/infrastructure/repositories/template.repository';
import { StorageFactory } from '@/infrastructure/storage/storage-factory';

/**
 * GET /api/templates/[id]
 * Get template by ID
 *
 * REFACTORED: Uses TemplateRepository instead of direct Prisma access
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const repository = new TemplateRepository();

    const template = await repository.findByIdWithDetails(id);

    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ template });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * DELETE /api/templates/[id]
 * Delete template
 *
 * REFACTORED: Uses infrastructure adapters
 * - TemplateRepository for database
 * - StorageFactory for file deletion
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const repository = new TemplateRepository();
    const storage = StorageFactory.create();

    // Find template
    const template = await repository.findById(id);

    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    // Delete the file from storage (S3 or local)
    const deleteResult = await storage.delete(template.filePath);
    if (!deleteResult.success) {
      console.warn(`Failed to delete template file from storage: ${template.filePath}`);
      // Continue even if file deletion fails
    }

    // Delete from database (cascades to mappings and jobs)
    await repository.delete(id);

    return NextResponse.json({
      message: 'Template deleted successfully',
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PATCH /api/templates/[id]
 * Update template
 *
 * REFACTORED: Uses TemplateRepository instead of direct Prisma access
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, description } = body;

    const repository = new TemplateRepository();
    const template = await repository.update(id, {
      ...(name && { name }),
      ...(description !== undefined && { description }),
    });

    return NextResponse.json({
      template,
      message: 'Template updated successfully',
    });
  } catch (error) {
    return handleApiError(error);
  }
}
