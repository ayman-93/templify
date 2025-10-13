import { NextRequest, NextResponse } from 'next/server';
import { getJobStatus } from '@/lib/queue';
import { prisma } from '@/lib/prisma';

// GET: Get real-time job progress
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await params;
    // Get job from database
    const dbJob = await prisma.generationJob.findUnique({
      where: { id: jobId },
      select: {
        id: true,
        status: true,
        totalRows: true,
        processedRows: true,
        errorMessage: true,
        createdAt: true,
        completedAt: true,
      },
    });

    if (!dbJob) {
      return NextResponse.json(
        { error: 'Job not found' },
        { status: 404 }
      );
    }

    // Try to get queue job status for real-time progress
    const queueJob = await getJobStatus(jobId);

    // Calculate progress percentage
    let progressPercentage = 0;
    if (dbJob.totalRows > 0) {
      progressPercentage = Math.round(
        (dbJob.processedRows / dbJob.totalRows) * 100
      );
    }

    // If job is in queue, use queue progress
    if (queueJob && queueJob.progress) {
      progressPercentage = queueJob.progress as number;
    }

    return NextResponse.json({
      jobId: dbJob.id,
      status: dbJob.status,
      progress: progressPercentage,
      totalRows: dbJob.totalRows,
      processedRows: dbJob.processedRows,
      errorMessage: dbJob.errorMessage,
      createdAt: dbJob.createdAt,
      completedAt: dbJob.completedAt,
      isComplete:
        dbJob.status === 'COMPLETED' ||
        dbJob.status === 'FAILED' ||
        dbJob.status === 'CANCELLED',
      queueState: queueJob?.state || null,
    });
  } catch (error) {
    console.error('Error fetching job progress:', error);
    return NextResponse.json(
      { error: 'Failed to fetch job progress' },
      { status: 500 }
    );
  }
}
