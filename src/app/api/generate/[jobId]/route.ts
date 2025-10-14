import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET: Get job status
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
            id: true,
            name: true,
          },
        },
        mapping: {
          select: {
            id: true,
            name: true,
          },
        },
        excelFile: {
          select: {
            id: true,
            name: true,
            originalName: true,
          },
        },
        documents: {
          orderBy: { rowIndex: 'asc' },
          select: {
            id: true,
            rowIndex: true,
            fileName: true,
            fileSize: true,
            generatedAt: true,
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

    // Count successful documents
    const successfulDocs = job.documents.length;

    // Parse errors from errorMessage
    let errorCount = 0;
    if (job.errorMessage) {
      try {
        const errors = JSON.parse(job.errorMessage);
        errorCount = Array.isArray(errors) ? errors.length : 0;
      } catch {
        // Ignore parse errors
      }
    }

    const totalDocuments = successfulDocs;
    const successRate = totalDocuments > 0
      ? Math.round((successfulDocs / totalDocuments) * 100)
      : 0;

    // Build response with statistics
    const response = {
      job: {
        id: job.id,
        status: job.status,
        createdAt: job.createdAt.toISOString(),
        completedAt: job.completedAt?.toISOString() || null,
        totalRows: job.totalRows,
        processedRows: job.processedRows,
        template: job.template,
        excelFile: job.excelFile,
        mapping: job.mapping,
        documentCount: totalDocuments,
        successfulDocs,
        errorCount,
        successRate,
        documents: job.documents.map((doc) => ({
          id: doc.id,
          rowIndex: doc.rowIndex,
          fileName: doc.fileName,
          fileSize: doc.fileSize,
          generatedAt: doc.generatedAt.toISOString(),
        })),
      },
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Error fetching job:', error);
    return NextResponse.json(
      { error: 'Failed to fetch job' },
      { status: 500 }
    );
  }
}
