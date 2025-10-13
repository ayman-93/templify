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

    return NextResponse.json({ job });
  } catch (error) {
    console.error('Error fetching job:', error);
    return NextResponse.json(
      { error: 'Failed to fetch job' },
      { status: 500 }
    );
  }
}
