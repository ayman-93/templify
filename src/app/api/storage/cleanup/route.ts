import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/shared/errors/api-error-handler';
import { StorageFactory } from '@/infrastructure/storage/storage-factory';
import { JobRepository } from '@/infrastructure/repositories/job.repository';

/**
 * POST /api/storage/cleanup
 * Clean up old files and jobs
 *
 * REFACTORED: Uses infrastructure adapters
 * - StorageFactory for file cleanup
 * - JobRepository for database cleanup
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { olderThanDays = 7, directory = 'generated' } = body;

    // Validate authorization
    const authHeader = request.headers.get('authorization');
    const expectedToken = process.env.CLEANUP_API_TOKEN;

    if (expectedToken && authHeader !== `Bearer ${expectedToken}`) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    console.log(`[Cleanup] Starting cleanup for files older than ${olderThanDays} days in ${directory}`);

    // 1. Clean up old files from storage
    const storage = StorageFactory.create();
    const cleanupResult = await storage.cleanupOldFiles(directory, olderThanDays);

    if (!cleanupResult.success) {
      return NextResponse.json(
        { error: 'Cleanup failed' },
        { status: 500 }
      );
    }

    // 2. Clean up old completed/failed jobs from database
    const jobRepository = new JobRepository();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const deletedJobsCount = await jobRepository.deleteOldCompletedJobs(cutoffDate);

    console.log(`[Cleanup] Deleted ${cleanupResult.deleted} files and ${deletedJobsCount} jobs`);

    return NextResponse.json({
      success: true,
      filesDeleted: cleanupResult.deleted,
      jobsDeleted: deletedJobsCount,
      olderThanDays,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
