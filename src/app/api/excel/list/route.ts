import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET: List all uploaded Excel files
export async function GET() {
  try {
    // Fetch Excel files from ExcelFile table
    const excelFiles = await prisma.excelFile.findMany({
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
        _count: {
          select: {
            jobs: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return NextResponse.json({
      excelFiles,
      count: excelFiles.length,
    });
  } catch (error) {
    console.error('Error listing Excel files:', error);
    return NextResponse.json(
      { error: 'Failed to list Excel files' },
      { status: 500 }
    );
  }
}
