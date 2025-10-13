import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseExcelFile } from '@/lib/excel-parser';
import { downloadFile, deleteFile } from '@/lib/storage';
import { existsSync } from 'fs';
import { mkdir, unlink } from 'fs/promises';
import path from 'path';

// GET: Get Excel file details and preview by Excel file ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: excelFileId } = await params;

    // Fetch Excel file from ExcelFile table
    const excelFile = await prisma.excelFile.findUnique({
      where: { id: excelFileId },
      select: {
        id: true,
        name: true,
        filePath: true,
        originalName: true,
        headerRowNumber: true,
        totalRows: true,
        totalColumns: true,
        columns: true,
        sheetNames: true,
        fileSize: true,
        createdAt: true,
      },
    });

    if (!excelFile) {
      return NextResponse.json({ error: 'Excel file not found' }, { status: 404 });
    }

    const excelFilePath = excelFile.filePath;
    let localExcelPath = excelFilePath;
    let tempExcelPath: string | null = null;

    console.log(`[Excel Details API] Excel path from database: ${excelFilePath}`);

    // Download Excel file if it's an S3 URL
    if (excelFilePath.startsWith('s3://') || excelFilePath.startsWith('http://') || excelFilePath.startsWith('https://')) {
      console.log(`[Excel Details API] Detected remote Excel file, downloading...`);
      const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
      const tempDir = path.join(UPLOAD_DIR, 'temp');

      // Create temp directory if needed
      if (!existsSync(tempDir)) {
        await mkdir(tempDir, { recursive: true });
      }

      tempExcelPath = path.join(tempDir, `excel_preview_${Date.now()}.xlsx`);
      console.log(`[Excel Details API] Download destination: ${tempExcelPath}`);

      const downloadResult = await downloadFile(excelFilePath, tempExcelPath);

      if (!downloadResult.success) {
        const errorMsg = `Failed to download Excel file: ${downloadResult.error}`;
        console.error(`[Excel Details API] ${errorMsg}`);
        return NextResponse.json({ error: errorMsg }, { status: 500 });
      }

      if (!existsSync(tempExcelPath)) {
        const errorMsg = `Excel download reported success but file not found`;
        console.error(`[Excel Details API] ${errorMsg}`);
        return NextResponse.json({ error: errorMsg }, { status: 500 });
      }

      localExcelPath = tempExcelPath;
      console.log(`[Excel Details API] Excel downloaded successfully`);
    } else {
      // Local file path - verify it exists
      console.log(`[Excel Details API] Using local Excel file`);
      if (!existsSync(excelFilePath)) {
        return NextResponse.json(
          { error: 'Excel file not found at local path' },
          { status: 404 }
        );
      }
    }

    // Parse Excel file to get preview (first 5 rows) using stored header row
    const parseResult = await parseExcelFile(localExcelPath, 0, excelFile.headerRowNumber);

    // Clean up temp file if it was downloaded
    if (tempExcelPath && existsSync(tempExcelPath)) {
      await unlink(tempExcelPath).catch((err) => {
        console.warn(`[Excel Details API] Failed to delete temp file:`, err);
      });
    }

    if (!parseResult.success) {
      return NextResponse.json(
        { error: `Failed to parse Excel file: ${parseResult.error}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      id: excelFile.id,
      name: excelFile.name,
      filePath: excelFilePath,
      originalName: excelFile.originalName,
      headerRowNumber: excelFile.headerRowNumber,
      columns: parseResult.columns,
      rows: parseResult.rows,
      rowCount: parseResult.rowCount,
      totalRows: excelFile.totalRows,
      totalColumns: excelFile.totalColumns,
      sheetNames: excelFile.sheetNames,
      fileSize: excelFile.fileSize,
      uploadedAt: excelFile.createdAt,
      message: 'Excel file details retrieved successfully',
    });
  } catch (error) {
    console.error('Error fetching Excel file details:', error);
    return NextResponse.json(
      { error: 'Failed to fetch Excel file details' },
      { status: 500 }
    );
  }
}

// DELETE: Delete an Excel file
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const excelFileId = params.id;

    // Fetch Excel file to get file path and check usage
    const excelFile = await prisma.excelFile.findUnique({
      where: { id: excelFileId },
      include: {
        _count: {
          select: {
            jobs: true,
            mappings: true,
          },
        },
      },
    });

    if (!excelFile) {
      return NextResponse.json({ error: 'Excel file not found' }, { status: 404 });
    }

    // Check if file is being used
    if (excelFile._count.jobs > 0 || excelFile._count.mappings > 0) {
      return NextResponse.json(
        {
          error: 'Cannot delete Excel file that is being used',
          details: `This file is used in ${excelFile._count.jobs} job(s) and ${excelFile._count.mappings} mapping(s)`,
        },
        { status: 400 }
      );
    }

    const filePath = excelFile.filePath;

    // Delete from storage (S3 or local) - deleteFile handles both cases
    const deleteSuccess = await deleteFile(filePath);
    if (!deleteSuccess) {
      console.warn(`[Excel Delete] Failed to delete file from storage: ${filePath}`);
      // Continue with database deletion even if file deletion fails
    }

    // Delete from database
    await prisma.excelFile.delete({
      where: { id: excelFileId },
    });

    return NextResponse.json({
      message: 'Excel file deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting Excel file:', error);
    return NextResponse.json(
      { error: 'Failed to delete Excel file' },
      { status: 500 }
    );
  }
}
