import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseExcelFile } from '@/lib/excel-parser';
import { addDocumentGenerationJob } from '@/lib/queue';
import { downloadFile, uploadMultipleFiles, deleteFile } from '@/lib/storage';
import { existsSync } from 'fs';

// POST: Generate documents (with background queue support)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      templateId,
      mappingId,
      excelFilePath,
      headerRowNumber = 1,
      outputFormat = 'docx',
      useQueue = true // Option to use queue or process immediately
    } = body;

    if (!templateId || !mappingId || !excelFilePath) {
      return NextResponse.json(
        { error: 'templateId, mappingId, and excelFilePath are required' },
        { status: 400 }
      );
    }

    // Fetch template
    const template = await prisma.template.findUnique({
      where: { id: templateId },
    });

    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    // Fetch mapping
    const mapping = await prisma.mapping.findUnique({
      where: { id: mappingId },
    });

    if (!mapping) {
      return NextResponse.json(
        { error: 'Mapping not found' },
        { status: 404 }
      );
    }

    // Download Excel file if it's an S3 URL
    let localExcelPath = excelFilePath;
    let tempExcelPath: string | null = null;
    console.log(`[Generate API] Excel path from request: ${excelFilePath}`);

    if (excelFilePath.startsWith('s3://') || excelFilePath.startsWith('http://') || excelFilePath.startsWith('https://')) {
      console.log(`[Generate API] Detected remote Excel file, downloading...`);
      const path = await import('path');
      const { mkdir } = await import('fs/promises');

      const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
      const tempDir = path.join(UPLOAD_DIR, 'temp');

      // Create temp directory if needed
      if (!existsSync(tempDir)) {
        await mkdir(tempDir, { recursive: true });
      }

      tempExcelPath = path.join(tempDir, `excel_${Date.now()}.xlsx`);
      console.log(`[Generate API] Download destination: ${tempExcelPath}`);

      const downloadResult = await downloadFile(excelFilePath, tempExcelPath);

      if (!downloadResult.success) {
        const errorMsg = `Failed to download Excel file from ${excelFilePath}: ${downloadResult.error}`;
        console.error(`[Generate API] ${errorMsg}`);
        return NextResponse.json(
          { error: errorMsg },
          { status: 500 }
        );
      }

      // Verify the downloaded file exists
      if (!existsSync(tempExcelPath)) {
        const errorMsg = `Excel download reported success but file not found at ${tempExcelPath}`;
        console.error(`[Generate API] ${errorMsg}`);
        return NextResponse.json(
          { error: errorMsg },
          { status: 500 }
        );
      }

      localExcelPath = tempExcelPath;
      console.log(`[Generate API] Excel downloaded successfully to ${localExcelPath}`);
    } else {
      // Local file path - verify it exists
      console.log(`[Generate API] Using local Excel file`);
      if (!existsSync(excelFilePath)) {
        return NextResponse.json(
          { error: 'Excel file not found' },
          { status: 404 }
        );
      }
      console.log(`[Generate API] Local Excel file verified`);
    }

    console.log(`[Generate API] Final Excel path for parsing: ${localExcelPath}`);

    // Parse Excel file with custom header row
    const excelResult = await parseExcelFile(localExcelPath, 0, headerRowNumber);

    if (!excelResult.success) {
      return NextResponse.json(
        { error: `Failed to parse Excel file: ${excelResult.error}` },
        { status: 500 }
      );
    }

    // Create generation job
    const job = await prisma.generationJob.create({
      data: {
        templateId,
        mappingId,
        excelFilePath,
        status: useQueue ? 'PENDING' : 'PROCESSING',
        totalRows: excelResult.rowCount,
        processedRows: 0,
      },
    });

    // Decide: Queue for large batches, immediate for small ones
    const shouldUseQueue = useQueue && excelResult.rowCount > 50;

    if (shouldUseQueue) {
      // Add job to queue for background processing
      const mappingConfig = mapping.mappingConfig as Record<string, string>;

      await addDocumentGenerationJob({
        jobId: job.id,
        templateId,
        mappingId,
        excelFilePath,
        headerRowNumber,
        outputFormat,
        templatePath: template.filePath,
        mappingConfig,
        excelData: {
          columns: excelResult.columns,
          rows: excelResult.rows,
          rowCount: excelResult.rowCount,
        },
      });

      // Clean up temporary downloaded Excel file after queuing job
      // Job payload already contains all Excel data, so temp file is no longer needed
      if (tempExcelPath && existsSync(tempExcelPath)) {
        console.log(`[Generate API] Cleaning up temporary Excel file after queuing: ${tempExcelPath}`);
        const { unlink } = await import('fs/promises');
        await unlink(tempExcelPath).catch((err) => {
          console.warn(`[Generate API] Failed to delete temp Excel ${tempExcelPath}:`, err.message);
        });
      }

      return NextResponse.json({
        jobId: job.id,
        status: 'PENDING',
        message: 'Job queued for background processing',
        totalRows: excelResult.rowCount,
        usePolling: true, // Client should poll for status
      });
    } else {
      // Process immediately (synchronous) for small batches
      const { generateDocuments } = await import('@/lib/docx-processor');
      const { mapDataToPlaceholders } = await import('@/lib/excel-parser');
      const path = await import('path');
      const { mkdir } = await import('fs/promises');

      const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

      // Create output directory
      const outputDir = path.join(UPLOAD_DIR, 'generated', job.id);
      if (!existsSync(outputDir)) {
        await mkdir(outputDir, { recursive: true });
      }

      // Update status to processing
      await prisma.generationJob.update({
        where: { id: job.id },
        data: { status: 'PROCESSING' },
      });

      // Download template file if it's an S3 URL
      let localTemplatePath = template.filePath;
      console.log(`[Generate API] Template path from database: ${template.filePath}`);

      if (template.filePath.startsWith('s3://') || template.filePath.startsWith('http://') || template.filePath.startsWith('https://')) {
        console.log(`[Generate API] Detected remote template, downloading...`);
        const tempTemplatePath = path.join(outputDir, 'template.docx');
        console.log(`[Generate API] Download destination: ${tempTemplatePath}`);

        const downloadResult = await downloadFile(template.filePath, tempTemplatePath);

        if (!downloadResult.success) {
          const errorMsg = `Failed to download template from ${template.filePath}: ${downloadResult.error}`;
          console.error(`[Generate API] ${errorMsg}`);

          await prisma.generationJob.update({
            where: { id: job.id },
            data: {
              status: 'FAILED',
              errorMessage: errorMsg,
              completedAt: new Date(),
            },
          });

          return NextResponse.json(
            { error: errorMsg },
            { status: 500 }
          );
        }

        // Verify the downloaded file exists
        if (!existsSync(tempTemplatePath)) {
          const errorMsg = `Template download reported success but file not found at ${tempTemplatePath}`;
          console.error(`[Generate API] ${errorMsg}`);

          await prisma.generationJob.update({
            where: { id: job.id },
            data: {
              status: 'FAILED',
              errorMessage: errorMsg,
              completedAt: new Date(),
            },
          });

          return NextResponse.json(
            { error: errorMsg },
            { status: 500 }
          );
        }

        localTemplatePath = tempTemplatePath;
        console.log(`[Generate API] Template downloaded successfully to ${localTemplatePath}`);
      } else {
        // Local file path - verify it exists
        console.log(`[Generate API] Using local template file`);
        if (!existsSync(template.filePath)) {
          const errorMsg = `Template file not found at local path: ${template.filePath}`;
          console.error(`[Generate API] ${errorMsg}`);

          await prisma.generationJob.update({
            where: { id: job.id },
            data: {
              status: 'FAILED',
              errorMessage: errorMsg,
              completedAt: new Date(),
            },
          });

          return NextResponse.json(
            { error: errorMsg },
            { status: 404 }
          );
        }
        console.log(`[Generate API] Local template file verified`);
      }

      console.log(`[Generate API] Final template path for processing: ${localTemplatePath}`);

      // Map Excel data to template placeholders
      const mappingConfig = mapping.mappingConfig as Record<string, string>;
      const mappedData = excelResult.rows.map((row) =>
        mapDataToPlaceholders(row, mappingConfig)
      );

      // Generate documents
      const generationResult = await generateDocuments(
        localTemplatePath,
        mappedData,
        outputDir,
        'document_{{index}}.docx'
      );

      // Upload generated files to cloud storage if configured
      const storageType = process.env.STORAGE_TYPE || 'local';
      let outputFileUrls: string[] = generationResult.generatedFiles;

      if (storageType === 's3') {
        console.log(`[Generate API] Uploading ${generationResult.generatedFiles.length} files to S3...`);

        const filesToUpload = generationResult.generatedFiles.map((filePath) => ({
          localPath: filePath,
          storageKey: `generated/${job.id}/${path.basename(filePath)}`,
          contentType: outputFormat === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }));

        const uploadResult = await uploadMultipleFiles(filesToUpload);

        console.log(`[Generate API] Uploaded ${uploadResult.results.filter(r => r.success).length}/${filesToUpload.length} files to S3`);

        // Use S3 URLs if upload succeeded, otherwise keep local paths
        const s3Urls = uploadResult.results
          .filter((result) => result.success)
          .map((result) => result.url || result.key || '');

        if (s3Urls.length > 0) {
          outputFileUrls = s3Urls;
          console.log(`[Generate API] Stored ${s3Urls.length} S3 URLs in database`);

          // Cleanup local files after successful S3 upload
          console.log(`[Generate API] Cleaning up ${generationResult.generatedFiles.length} local files...`);

          try {
            const { unlink, rm } = await import('fs/promises');

            // Delete generated documents
            for (const localFile of generationResult.generatedFiles) {
              await unlink(localFile).catch((err) => {
                console.warn(`[Generate API] Failed to delete ${localFile}:`, err.message);
              });
            }

            // Delete downloaded template if it was downloaded from S3
            if (localTemplatePath.includes(outputDir) && existsSync(localTemplatePath)) {
              console.log(`[Generate API] Deleting downloaded template: ${localTemplatePath}`);
              await unlink(localTemplatePath).catch((err) => {
                console.warn(`[Generate API] Failed to delete template ${localTemplatePath}:`, err.message);
              });
            }

            // Delete downloaded Excel file if it was downloaded from S3
            if (tempExcelPath && existsSync(tempExcelPath)) {
              console.log(`[Generate API] Deleting downloaded Excel file: ${tempExcelPath}`);
              await unlink(tempExcelPath).catch((err) => {
                console.warn(`[Generate API] Failed to delete Excel ${tempExcelPath}:`, err.message);
              });
            }

            // Delete the entire job directory
            console.log(`[Generate API] Deleting job directory: ${outputDir}`);
            await rm(outputDir, { recursive: true, force: true }).catch((err) => {
              console.warn(`[Generate API] Failed to delete directory ${outputDir}:`, err.message);
            });

            console.log(`[Generate API] Local cleanup completed successfully`);
          } catch (error) {
            console.warn(`[Generate API] Cleanup error (non-fatal):`, error);
          }
        } else {
          console.warn(`[Generate API] S3 upload failed, storing local paths as fallback`);
        }
      }

      // Update job status
      await prisma.generationJob.update({
        where: { id: job.id },
        data: {
          status: generationResult.success ? 'COMPLETED' : 'FAILED',
          processedRows: generationResult.generatedFiles.length,
          outputFiles: outputFileUrls,
          errorMessage:
            generationResult.errors.length > 0
              ? JSON.stringify(generationResult.errors)
              : null,
          completedAt: new Date(),
        },
      });

      // Clean up temporary downloaded Excel file if it exists
      if (tempExcelPath && existsSync(tempExcelPath)) {
        console.log(`[Generate API] Cleaning up temporary Excel file: ${tempExcelPath}`);
        const { unlink } = await import('fs/promises');
        await unlink(tempExcelPath).catch((err) => {
          console.warn(`[Generate API] Failed to delete temp Excel ${tempExcelPath}:`, err.message);
        });
      }

      return NextResponse.json({
        jobId: job.id,
        status: generationResult.success ? 'COMPLETED' : 'FAILED',
        totalRows: excelResult.rowCount,
        generatedFiles: generationResult.generatedFiles.length,
        errors: generationResult.errors,
        message: generationResult.success
          ? 'Documents generated successfully'
          : 'Document generation completed with errors',
        usePolling: false,
      });
    }
  } catch (error) {
    console.error('Error generating documents:', error);
    return NextResponse.json(
      { error: 'Failed to generate documents' },
      { status: 500 }
    );
  }
}
