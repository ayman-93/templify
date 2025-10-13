import { NextRequest, NextResponse } from 'next/server';
import { cleanupOldFiles } from '@/lib/storage';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { olderThanDays = 7, directory = 'generated' } = body;

    // Validate authorization (add your auth logic here)
    const authHeader = request.headers.get('authorization');
    const expectedToken = process.env.CLEANUP_API_TOKEN;

    if (expectedToken && authHeader !== `Bearer ${expectedToken}`) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    console.log(`[Cleanup] Starting cleanup for files older than ${olderThanDays} days in ${directory}`);

    // Clean up old files from storage
    const cleanupResult = await cleanupOldFiles(directory, olderThanDays);

    if (!cleanupResult.success) {
      return NextResponse.json(
        { error: 'Cleanup failed' },
        { status: 500 }
      );
    }

    // Clean up old completed/failed jobs from database
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const deletedJobs = await prisma.generationJob.deleteMany({
      where: {
        completedAt: {
          lt: cutoffDate,
        },
        status: {
          in: ['COMPLETED', 'FAILED'],
        },
      },
    });

    console.log(`[Cleanup] Deleted ${cleanupResult.deleted} files and ${deletedJobs.count} jobs`);

    return NextResponse.json({
      success: true,
      filesDeleted: cleanupResult.deleted,
      jobsDeleted: deletedJobs.count,
      olderThanDays,
    });
  } catch (error) {
    console.error('Error during cleanup:', error);
    return NextResponse.json(
      { error: 'Cleanup failed' },
      { status: 500 }
    );
  }
}
