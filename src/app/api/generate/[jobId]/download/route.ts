import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import archiver from 'archiver';
import { createReadStream, existsSync } from 'fs';
import { downloadFile, getStorageType } from '@/lib/storage';
import { mkdir, unlink } from 'fs/promises';
import path from 'path';

// GET: Download generated documents as ZIP
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await params;
    const job = await prisma.generationJob.findUnique({
      where: { id: jobId },
      include: {
        template: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!job) {
      return NextResponse.json(
        { error: 'Job not found' },
        { status: 404 }
      );
    }

    if (job.status !== 'COMPLETED') {
      return NextResponse.json(
        { error: 'Job is not completed yet' },
        { status: 400 }
      );
    }

    const outputFiles = job.outputFiles as string[];

    if (!outputFiles || outputFiles.length === 0) {
      return NextResponse.json(
        { error: 'No files generated' },
        { status: 404 }
      );
    }

    const storageType = getStorageType();
    const localFilePaths: string[] = [];
    const tempDir = path.join(process.env.UPLOAD_DIR || './uploads', 'temp', `download_${job.id}`);

    try {
      // Download S3 files to temporary directory if needed
      if (storageType === 's3') {
        console.log(`[ZIP Download] Downloading ${outputFiles.length} files from S3...`);

        // Create temp directory
        if (!existsSync(tempDir)) {
          await mkdir(tempDir, { recursive: true });
        }

        // Download each file
        for (const s3Url of outputFiles) {
          const fileName = path.basename(s3Url.replace(/\?.*$/, '')); // Remove query params
          const localPath = path.join(tempDir, fileName);

          const downloadResult = await downloadFile(s3Url, localPath);

          if (downloadResult.success && existsSync(localPath)) {
            localFilePaths.push(localPath);
          } else {
            console.warn(`[ZIP Download] Failed to download ${s3Url}: ${downloadResult.error}`);
          }
        }

        if (localFilePaths.length === 0) {
          return NextResponse.json(
            { error: 'Failed to download files from storage' },
            { status: 500 }
          );
        }

        console.log(`[ZIP Download] Downloaded ${localFilePaths.length}/${outputFiles.length} files`);
      } else {
        // Local storage - verify files exist
        for (const filePath of outputFiles) {
          if (existsSync(filePath)) {
            localFilePaths.push(filePath);
          } else {
            console.warn(`[ZIP Download] Local file not found: ${filePath}`);
          }
        }

        if (localFilePaths.length === 0) {
          return NextResponse.json(
            { error: 'No files found in local storage' },
            { status: 404 }
          );
        }
      }

      // Create ZIP archive
      const archive = archiver('zip', {
        zlib: { level: 9 },
      });

      // Set response headers for ZIP download
      const fileName = `${job.template.name.replace(/[^a-z0-9]/gi, '_')}_${job.id}.zip`;

      const response = new NextResponse(archive as unknown as ReadableStream, {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${fileName}"`,
        },
      });

      // Add files to archive
      localFilePaths.forEach((filePath) => {
        const fileName = path.basename(filePath);
        archive.append(createReadStream(filePath), { name: fileName });
      });

      // Finalize archive
      archive.on('end', async () => {
        // Clean up temporary files after archive is sent
        if (storageType === 's3' && existsSync(tempDir)) {
          console.log(`[ZIP Download] Cleaning up temp directory: ${tempDir}`);
          for (const filePath of localFilePaths) {
            await unlink(filePath).catch(() => {});
          }
          // Remove temp directory
          await import('fs/promises').then(({ rm }) =>
            rm(tempDir, { recursive: true, force: true }).catch(() => {})
          );
        }
      });

      archive.finalize();

      return response;
    } catch (error) {
      // Clean up temp files on error
      if (storageType === 's3' && existsSync(tempDir)) {
        for (const filePath of localFilePaths) {
          await unlink(filePath).catch(() => {});
        }
        await import('fs/promises').then(({ rm }) =>
          rm(tempDir, { recursive: true, force: true }).catch(() => {})
        );
      }
      throw error;
    }
  } catch (error) {
    console.error('Error downloading files:', error);
    return NextResponse.json(
      { error: 'Failed to download files' },
      { status: 500 }
    );
  }
}
