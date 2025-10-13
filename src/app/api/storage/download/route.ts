import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/shared/errors/api-error-handler';
import { StorageFactory } from '@/infrastructure/storage/storage-factory';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

/**
 * GET /api/storage/download
 * Get download URL or serve file directly
 *
 * REFACTORED: Uses StorageFactory instead of lib storage
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const key = searchParams.get('key');
    const expiresIn = searchParams.get('expiresIn');

    if (!key) {
      return NextResponse.json(
        { error: 'Storage key is required' },
        { status: 400 }
      );
    }

    const storage = StorageFactory.create();

    // Get download URL (signed URL for S3/R2, or local path)
    const result = await storage.getDownloadUrl(
      key,
      expiresIn ? parseInt(expiresIn) : 3600
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to generate download URL' },
        { status: 500 }
      );
    }

    // For local storage, serve the file directly
    if (result.url?.startsWith('/api/storage/download')) {
      const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
      const filePath = path.join(UPLOAD_DIR, key);

      if (!existsSync(filePath)) {
        return NextResponse.json(
          { error: 'File not found' },
          { status: 404 }
        );
      }

      const fileBuffer = await readFile(filePath);
      const fileName = path.basename(filePath);

      // Determine content type based on extension
      let contentType = 'application/octet-stream';
      if (fileName.endsWith('.docx')) {
        contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      } else if (fileName.endsWith('.pdf')) {
        contentType = 'application/pdf';
      } else if (fileName.endsWith('.xlsx')) {
        contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      } else if (fileName.endsWith('.zip')) {
        contentType = 'application/zip';
      }

      return new NextResponse(fileBuffer as unknown as BodyInit, {
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename="${fileName}"`,
        },
      });
    }

    // For S3/R2, return signed URL for client to download
    return NextResponse.json({
      url: result.url,
      expiresIn: expiresIn ? parseInt(expiresIn) : 3600,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
