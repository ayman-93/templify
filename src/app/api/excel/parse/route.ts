import { NextRequest, NextResponse } from 'next/server';
import { parseExcelFile, parseExcelFilePreview, getExcelSheets, getExcelPreviewRows } from '@/lib/excel-parser';
import { writeFile, mkdir, unlink, stat } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { uploadFile, testStorageConnection } from '@/lib/storage';
import { prisma } from '@/lib/prisma';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// POST: Upload and parse Excel file
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const name = formData.get('name') as string;
    const previewOnly = formData.get('previewOnly') === 'true';
    const getPreview = formData.get('getPreview') === 'true';
    const sheetIndex = parseInt(formData.get('sheetIndex') as string) || 0;
    const headerRowNumber = parseInt(formData.get('headerRowNumber') as string) || 1;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      return NextResponse.json(
        { error: 'Only Excel files (.xlsx, .xls) are supported' },
        { status: 400 }
      );
    }

    // Create upload directory if it doesn't exist
    const excelDir = path.join(UPLOAD_DIR, 'excel');
    if (!existsSync(excelDir)) {
      await mkdir(excelDir, { recursive: true });
    }

    // Generate unique filename
    const timestamp = Date.now();
    const originalName = file.name.replace(/[^a-z0-9.]/gi, '_').toLowerCase();
    const fileName = `${timestamp}_${originalName}`;
    const filePath = path.join(excelDir, fileName);

    // Convert file to buffer and save
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(filePath, buffer);

    // Get sheet names and process file BEFORE uploading to S3
    const sheetsResult = await getExcelSheets(filePath);

    if (!sheetsResult.success) {
      return NextResponse.json(
        { error: `Failed to read sheets: ${sheetsResult.error}` },
        { status: 500 }
      );
    }

    // If getPreview is true, return row preview for header selection
    if (getPreview) {
      const previewResult = await getExcelPreviewRows(filePath, 20, sheetIndex);

      if (!previewResult.success) {
        return NextResponse.json(
          { error: `Failed to get preview: ${previewResult.error}` },
          { status: 500 }
        );
      }

      // Upload to S3 and cleanup before returning preview
      const storageType = process.env.STORAGE_TYPE || 'local';
      let finalExcelPath = filePath;

      if (storageType === 's3') {
        console.log(`[Excel Upload] S3 mode: Uploading preview file to S3`);
        const connectionTest = await testStorageConnection();

        if (connectionTest.success) {
          const storageKey = `excel/${fileName}`;
          const uploadResult = await uploadFile(
            filePath,
            storageKey,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          );

          if (uploadResult.success) {
            finalExcelPath = uploadResult.url!;
            console.log(`[Excel Upload] Uploaded to S3: ${finalExcelPath}`);

            // Clean up local file after S3 upload
            await unlink(filePath).catch(() => {});
            console.log(`[Excel Upload] Cleaned up local file: ${filePath}`);
          }
        }
      }

      return NextResponse.json({
        filePath: finalExcelPath, // Return S3 URL or local path
        fileName: file.name,
        sheets: sheetsResult.sheets,
        previewRows: previewResult.rows,
        message: 'Excel preview retrieved successfully',
      });
    }

    // Parse Excel file with specified header row
    const parseResult = previewOnly
      ? await parseExcelFilePreview(filePath, 5, sheetIndex, headerRowNumber)
      : await parseExcelFile(filePath, sheetIndex, headerRowNumber);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: `Failed to parse Excel file: ${parseResult.error}` },
        { status: 500 }
      );
    }

    // Upload to S3 if configured
    const storageType = process.env.STORAGE_TYPE || 'local';
    let finalExcelPath = filePath;

    if (storageType === 's3') {
      console.log(`[Excel Upload] S3 mode: Testing storage connection`);
      const connectionTest = await testStorageConnection();

      if (!connectionTest.success) {
        await unlink(filePath).catch(() => {});
        return NextResponse.json(
          {
            error: `S3 storage not available: ${connectionTest.error}`,
            details: 'Please ensure MinIO/S3 service is running and configured correctly'
          },
          { status: 503 }
        );
      }

      console.log(`[Excel Upload] S3 connection verified, uploading to S3`);
      const storageKey = `excel/${fileName}`;
      const uploadResult = await uploadFile(
        filePath,
        storageKey,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );

      if (!uploadResult.success) {
        await unlink(filePath).catch(() => {});
        return NextResponse.json(
          { error: `Failed to upload to S3: ${uploadResult.error}` },
          { status: 500 }
        );
      }

      finalExcelPath = uploadResult.url!; // S3 URL
      console.log(`[Excel Upload] Uploaded to S3: ${finalExcelPath}`);

      // Clean up local file after S3 upload
      await unlink(filePath).catch(() => {});
      console.log(`[Excel Upload] Cleaned up local file: ${filePath}`);
    } else {
      console.log(`[Excel Upload] Local mode: Kept file at ${filePath}`);
    }

    // Get file size
    let fileSize: number | undefined;
    try {
      // Only get size if file still exists locally
      if (storageType === 'local' && existsSync(finalExcelPath)) {
        const stats = await stat(finalExcelPath);
        fileSize = stats.size;
      } else if (storageType === 's3') {
        fileSize = buffer.length; // Use original buffer size
      }
    } catch (error) {
      console.warn('[Excel Upload] Failed to get file size:', error);
    }

    // Create Excel file record in database
    const excelFile = await prisma.excelFile.create({
      data: {
        name: name || file.name, // Use provided name or original filename
        filePath: finalExcelPath,
        originalName: file.name,
        headerRowNumber,
        totalRows: parseResult.rowCount,
        totalColumns: parseResult.columns.length,
        columns: parseResult.columns,
        sheetNames: sheetsResult.sheets || [],
        fileSize,
      },
    });

    console.log(`[Excel Upload] Created ExcelFile record with ID: ${excelFile.id}`);

    return NextResponse.json({
      id: excelFile.id, // Return Excel file ID
      filePath: finalExcelPath, // S3 URL or local path
      fileName: file.name,
      sheets: sheetsResult.sheets,
      columns: parseResult.columns,
      rows: parseResult.rows,
      rowCount: parseResult.rowCount,
      previewOnly,
      headerRowNumber,
      message: 'Excel file parsed successfully',
    });
  } catch (error) {
    console.error('Error parsing Excel file:', error);
    return NextResponse.json(
      { error: 'Failed to parse Excel file' },
      { status: 500 }
    );
  }
}
