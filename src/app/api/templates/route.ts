import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { extractPlaceholders } from '@/lib/docx-processor';
import { uploadFile, testStorageConnection } from '@/lib/storage';
import { writeFile, mkdir, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import os from 'os';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// GET: List all templates
export async function GET() {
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

    return NextResponse.json({ templates });
  } catch (error) {
    console.error('Error fetching templates:', error);
    return NextResponse.json(
      { error: 'Failed to fetch templates' },
      { status: 500 }
    );
  }
}

// POST: Upload template and extract placeholders
export async function POST(request: NextRequest) {
  try {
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

    // Create upload directory if it doesn't exist
    const templatesDir = path.join(UPLOAD_DIR, 'templates');
    if (!existsSync(templatesDir)) {
      await mkdir(templatesDir, { recursive: true });
    }

    // Generate unique filename
    const timestamp = Date.now();
    const sanitizedName = name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const fileName = `${sanitizedName}_${timestamp}.docx`;
    const filePath = path.join(templatesDir, fileName);

    // Convert file to buffer and save to temporary location
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Save to temp location first for processing
    const tempPath = path.join(os.tmpdir(), `template_${timestamp}.docx`);
    await writeFile(tempPath, buffer);
    console.log(`[Template Upload] Saved temp file for processing: ${tempPath}`);

    // Extract placeholders from the template
    const extractionResult = await extractPlaceholders(tempPath);

    if (!extractionResult.success) {
      await unlink(tempPath).catch(() => {}); // Clean up temp file
      return NextResponse.json(
        { error: `Failed to extract placeholders: ${extractionResult.error}` },
        { status: 500 }
      );
    }

    console.log(`[Template Upload] Extracted ${extractionResult.placeholders.length} placeholders`);

    // Determine storage strategy based on STORAGE_TYPE
    const storageType = process.env.STORAGE_TYPE || 'local';
    let finalStoragePath: string;
    let uploadResult: Awaited<ReturnType<typeof uploadFile>>;

    if (storageType === 's3') {
      // S3 mode: Test connection first
      console.log(`[Template Upload] S3 mode: Testing storage connection`);
      const connectionTest = await testStorageConnection();

      if (!connectionTest.success) {
        await unlink(tempPath).catch(() => {});
        return NextResponse.json(
          {
            error: `S3 storage not available: ${connectionTest.error}`,
            details: 'Please ensure MinIO/S3 service is running and configured correctly'
          },
          { status: 503 }
        );
      }

      console.log(`[Template Upload] S3 connection verified, uploading directly to S3`);
      const storageKey = `templates/${fileName}`;
      uploadResult = await uploadFile(
        tempPath, // Upload from temp location
        storageKey,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );

      if (!uploadResult.success) {
        await unlink(tempPath).catch(() => {});
        return NextResponse.json(
          { error: `Failed to upload to S3: ${uploadResult.error}` },
          { status: 500 }
        );
      }

      finalStoragePath = uploadResult.url!; // S3 URL: s3://bucket/key
      console.log(`[Template Upload] Uploaded to S3: ${finalStoragePath}`);
    } else {
      // Local mode: Save permanently to local filesystem
      console.log(`[Template Upload] Local mode: Saving to filesystem`);
      await writeFile(filePath, buffer);
      finalStoragePath = filePath;
      uploadResult = {
        success: true,
        url: filePath,
        key: `templates/${fileName}`,
      };
      console.log(`[Template Upload] Saved locally: ${finalStoragePath}`);
    }

    // Clean up temp file
    await unlink(tempPath).catch(() => {});

    // Create template record in database with storage info
    const template = await prisma.template.create({
      data: {
        name,
        description: description || null,
        filePath: finalStoragePath, // Use determined storage path
        placeholders: extractionResult.placeholders,
      },
    });

    console.log(`[Template Upload] Created template record: ${template.id}`);

    return NextResponse.json({
      template,
      message: 'Template uploaded successfully',
    });
  } catch (error) {
    console.error('Error uploading template:', error);
    return NextResponse.json(
      { error: 'Failed to upload template' },
      { status: 500 }
    );
  }
}
