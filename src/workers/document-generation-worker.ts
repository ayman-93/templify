import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { prisma } from '@/lib/prisma';
import { generateDocuments } from '@/lib/docx-processor';
import { mapDataToPlaceholders } from '@/lib/excel-parser';
import { uploadMultipleFiles, downloadFile } from '@/lib/storage';
import path from 'path';
import { existsSync } from 'fs';
import { mkdir } from 'fs/promises';
import { DocumentGenerationJobData } from '@/lib/queue';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// Redis connection for worker
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

// Process document generation jobs
async function processDocumentGeneration(
  job: Job<DocumentGenerationJobData>
): Promise<any> {
  const { jobId, templatePath, mappingConfig, excelData, outputFormat } = job.data;

  console.log(`[Worker] Processing job ${jobId}...`);

  try {
    // Update job status to PROCESSING
    await prisma.generationJob.update({
      where: { id: jobId },
      data: {
        status: 'PROCESSING',
        processedRows: 0,
      },
    });

    // Create output directory
    const outputDir = path.join(UPLOAD_DIR, 'generated', jobId);
    if (!existsSync(outputDir)) {
      await mkdir(outputDir, { recursive: true });
    }

    // Download template file if it's an S3 URL
    let localTemplatePath = templatePath;
    console.log(`[Worker] Template path from database: ${templatePath}`);

    if (templatePath.startsWith('s3://') || templatePath.startsWith('http://') || templatePath.startsWith('https://')) {
      console.log(`[Worker] Detected remote template, initiating download...`);
      const tempTemplatePath = path.join(outputDir, 'template.docx');
      console.log(`[Worker] Download destination: ${tempTemplatePath}`);

      const downloadResult = await downloadFile(templatePath, tempTemplatePath);

      if (!downloadResult.success) {
        const errorMsg = `Failed to download template from ${templatePath}: ${downloadResult.error}`;
        console.error(`[Worker] ${errorMsg}`);
        throw new Error(errorMsg);
      }

      // Verify the downloaded file exists
      if (!existsSync(tempTemplatePath)) {
        const errorMsg = `Template download reported success but file not found at ${tempTemplatePath}`;
        console.error(`[Worker] ${errorMsg}`);
        throw new Error(errorMsg);
      }

      localTemplatePath = tempTemplatePath;
      console.log(`[Worker] Template downloaded successfully to ${localTemplatePath}`);
    } else {
      // Local file path - verify it exists
      console.log(`[Worker] Using local template file`);
      if (!existsSync(templatePath)) {
        const errorMsg = `Template file not found at local path: ${templatePath}`;
        console.error(`[Worker] ${errorMsg}`);
        throw new Error(errorMsg);
      }
      console.log(`[Worker] Local template file verified`);
    }

    console.log(`[Worker] Final template path for processing: ${localTemplatePath}`);

    // Map Excel data to template placeholders
    const mappedData = excelData.rows.map((row) =>
      mapDataToPlaceholders(row, mappingConfig)
    );

    // Report initial progress
    await job.updateProgress(5);

    // Generate documents with progress updates
    const generationResult = await generateDocuments(
      localTemplatePath,
      mappedData,
      outputDir,
      'document_{{index}}.docx'
    );

    // Report progress after generation
    await job.updateProgress(70);

    // Upload generated files to cloud storage if configured
    const filesToUpload = generationResult.generatedFiles.map((filePath) => ({
      localPath: filePath,
      storageKey: `generated/${jobId}/${path.basename(filePath)}`,
      contentType: outputFormat === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }));

    console.log(`[Worker] Uploading ${filesToUpload.length} files to storage...`);
    const uploadResult = await uploadMultipleFiles(filesToUpload);

    await job.updateProgress(90);

    // Store storage URLs for cloud-based files
    const outputFileUrls = uploadResult.results
      .filter((result) => result.success)
      .map((result) => result.url || result.key || '');

    // Cleanup local files after successful S3 upload
    if (outputFileUrls.length > 0 && process.env.STORAGE_TYPE === 's3') {
      console.log(`[Worker] Cleaning up ${generationResult.generatedFiles.length} local files...`);

      try {
        const { unlink, rm } = await import('fs/promises');

        // Delete generated documents
        for (const localFile of generationResult.generatedFiles) {
          await unlink(localFile).catch((err) => {
            console.warn(`[Worker] Failed to delete ${localFile}:`, err.message);
          });
        }

        // Delete downloaded template if it was downloaded from S3
        if (localTemplatePath.includes(outputDir) && existsSync(localTemplatePath)) {
          console.log(`[Worker] Deleting downloaded template: ${localTemplatePath}`);
          await unlink(localTemplatePath).catch((err) => {
            console.warn(`[Worker] Failed to delete template ${localTemplatePath}:`, err.message);
          });
        }

        // Delete the entire job directory
        console.log(`[Worker] Deleting job directory: ${outputDir}`);
        await rm(outputDir, { recursive: true, force: true }).catch((err) => {
          console.warn(`[Worker] Failed to delete directory ${outputDir}:`, err.message);
        });

        console.log(`[Worker] Local cleanup completed successfully`);
      } catch (error) {
        console.warn(`[Worker] Cleanup error (non-fatal):`, error);
      }
    }

    // Update job status in database
    await prisma.generationJob.update({
      where: { id: jobId },
      data: {
        status: generationResult.success ? 'COMPLETED' : 'FAILED',
        processedRows: generationResult.generatedFiles.length,
        outputFiles: outputFileUrls.length > 0 ? outputFileUrls : generationResult.generatedFiles,
        errorMessage:
          generationResult.errors.length > 0
            ? JSON.stringify(generationResult.errors)
            : null,
        completedAt: new Date(),
      },
    });

    // Report completion
    await job.updateProgress(100);

    console.log(`[Worker] Uploaded ${uploadResult.results.filter(r => r.success).length}/${filesToUpload.length} files`);

    console.log(`[Worker] Job ${jobId} completed successfully`);

    return {
      success: generationResult.success,
      generatedFiles: generationResult.generatedFiles.length,
      errors: generationResult.errors,
    };
  } catch (error) {
    console.error(`[Worker] Job ${jobId} failed:`, error);

    // Update job status to FAILED
    await prisma.generationJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
        completedAt: new Date(),
      },
    });

    throw error;
  }
}

// Create worker
export const documentGenerationWorker = new Worker(
  'document-generation',
  processDocumentGeneration,
  {
    connection,
    concurrency: 3, // Process up to 3 jobs concurrently
    limiter: {
      max: 10, // Max 10 jobs
      duration: 60000, // Per minute
    },
  }
);

// Worker event handlers
documentGenerationWorker.on('completed', (job) => {
  console.log(`[Worker] Job ${job.id} completed`);
});

documentGenerationWorker.on('failed', (job, err) => {
  console.error(`[Worker] Job ${job?.id} failed:`, err);
});

documentGenerationWorker.on('error', (err) => {
  console.error('[Worker] Worker error:', err);
});

documentGenerationWorker.on('stalled', (jobId) => {
  console.warn(`[Worker] Job ${jobId} stalled`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('[Worker] Received SIGTERM, shutting down gracefully...');
  await documentGenerationWorker.close();
  await connection.quit();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('[Worker] Received SIGINT, shutting down gracefully...');
  await documentGenerationWorker.close();
  await connection.quit();
  process.exit(0);
});

console.log('[Worker] Document generation worker started');

export default documentGenerationWorker;
