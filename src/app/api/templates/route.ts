import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/shared/errors/api-error-handler';
import { StorageFactory } from '@/infrastructure/storage/storage-factory';
import { DocxProcessorAdapter } from '@/infrastructure/file-processors/docx-processor.adapter';
import { TemplateRepository } from '@/infrastructure/repositories/template.repository';
import { writeFile, unlink } from 'fs/promises';
import path from 'path';
import os from 'os';

/**
 * GET /api/templates
 * List all templates
 *
 * REFACTORED: Clean Architecture - thin controller
 */
export async function GET() {
  try {
    const repository = new TemplateRepository();
    const templates = await repository.findAllWithStats();

    return NextResponse.json({ templates });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/templates
 * Upload template and extract placeholders
 *
 * REFACTORED: Uses infrastructure adapters instead of lib imports
 * - StorageFactory for upload
 * - DocxProcessorAdapter for placeholder extraction
 * - TemplateRepository for database
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Parse and validate form data
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const name = formData.get('name') as string;
    const description = formData.get('description') as string;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    if (!name) {
      return NextResponse.json(
        { error: 'Template name is required' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!file.name.endsWith('.docx')) {
      return NextResponse.json(
        { error: 'Only .docx files are supported' },
        { status: 400 }
      );
    }

    // 2. Create infrastructure dependencies
    const storage = StorageFactory.create();
    const docxProcessor = new DocxProcessorAdapter();
    const repository = new TemplateRepository();

    // 3. Generate unique filename
    const timestamp = Date.now();
    const sanitizedName = name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const fileName = `${sanitizedName}_${timestamp}.docx`;

    // 4. Save to temp location for processing
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const tempPath = path.join(os.tmpdir(), `template_${timestamp}.docx`);
    await writeFile(tempPath, buffer);

    console.log(`[Template Upload] Saved temp file for processing: ${tempPath}`);

    try {
      // 5. Extract placeholders from the template
      const placeholders = await docxProcessor.extractPlaceholders(tempPath);
      console.log(`[Template Upload] Extracted ${placeholders.length} placeholders`);

      // 6. Upload to storage (S3 or local)
      const storageKey = `templates/${fileName}`;
      const uploadResult = await storage.upload({
        localPath: tempPath,
        storageKey,
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });

      if (!uploadResult.success) {
        throw new Error(uploadResult.error || 'Failed to upload template');
      }

      console.log(`[Template Upload] Uploaded to storage: ${uploadResult.url}`);

      // 7. Create template record in database
      const template = await repository.create({
        name,
        description: description || null,
        filePath: uploadResult.url!,
        placeholders,
      });

      console.log(`[Template Upload] Created template record: ${template.id}`);

      return NextResponse.json({
        template,
        message: 'Template uploaded successfully',
      });

    } finally {
      // 8. Clean up temp file
      await unlink(tempPath).catch(() => {});
    }

  } catch (error) {
    return handleApiError(error);
  }
}
