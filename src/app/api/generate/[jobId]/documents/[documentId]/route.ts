import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createReadStream, existsSync, statSync } from 'fs';
import { downloadFile, getStorageType } from '@/lib/storage';
import { mkdir, unlink } from 'fs/promises';
import path from 'path';

// GET: Download individual document
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string; documentId: string }> }
) {
  try {
    const { jobId, documentId } = await params;

    // Fetch document record
    const document = await prisma.generatedDocument.findFirst({
      where: {
        id: documentId,
        jobId: jobId,
      },
    });

    if (!document) {
      return NextResponse.json(
        { error: 'Document not found' },
        { status: 404 }
      );
    }

    const storageType = getStorageType();
    let localFilePath = document.filePath;

    // Download from S3 if needed
    if (storageType === 's3' || document.filePath.startsWith('http')) {
      console.log(`[Document Download] Downloading from S3: ${document.filePath}`);

      const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
      const tempDir = path.join(UPLOAD_DIR, 'temp', `download_${documentId}`);

      // Create temp directory
      if (!existsSync(tempDir)) {
        await mkdir(tempDir, { recursive: true });
      }

      localFilePath = path.join(tempDir, document.fileName);

      const downloadResult = await downloadFile(document.filePath, localFilePath);

      if (!downloadResult.success || !existsSync(localFilePath)) {
        console.error(`[Document Download] Failed to download: ${downloadResult.error}`);
        return NextResponse.json(
          { error: 'Failed to download document from storage' },
          { status: 500 }
        );
      }

      console.log(`[Document Download] Downloaded to: ${localFilePath}`);
    }

    // Verify local file exists
    if (!existsSync(localFilePath)) {
      console.error(`[Document Download] File not found: ${localFilePath}`);
      return NextResponse.json(
        { error: 'Document file not found' },
        { status: 404 }
      );
    }

    // Get file stats
    const stats = statSync(localFilePath);
    const fileStream = createReadStream(localFilePath);

    // Determine content type
    const contentType = document.fileName.endsWith('.pdf')
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    // Create response with file stream
    const response = new NextResponse(fileStream as unknown as ReadableStream, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': stats.size.toString(),
        'Content-Disposition': `attachment; filename="${document.fileName}"`,
      },
    });

    // Clean up temp file after response is sent (for S3 downloads)
    if (storageType === 's3' || document.filePath.startsWith('http')) {
      response.headers.set('X-Cleanup-Path', localFilePath);

      // Note: Cleanup will happen after stream completes
      // We can't await it here as the stream is still active
      fileStream.on('end', async () => {
        try {
          const tempDir = path.dirname(localFilePath);
          await unlink(localFilePath).catch(() => {});
          await import('fs/promises').then(({ rm }) =>
            rm(tempDir, { recursive: true, force: true }).catch(() => {})
          );
          console.log(`[Document Download] Cleaned up temp file: ${localFilePath}`);
        } catch (error) {
          console.warn(`[Document Download] Cleanup error:`, error);
        }
      });
    }

    return response;
  } catch (error) {
    console.error('[Document Download] Error:', error);
    return NextResponse.json(
      { error: 'Failed to download document' },
      { status: 500 }
    );
  }
}
