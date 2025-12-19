#!/usr/bin/env tsx
/**
 * Cleanup Script for Old Generated Documents
 *
 * This script runs on a schedule (e.g., via cron) to clean up old files
 * and completed/failed jobs from the system.
 *
 * Usage:
 *   tsx src/scripts/cleanup-storage.ts [days]
 *
 * Example:
 *   tsx src/scripts/cleanup-storage.ts 7  # Clean files older than 7 days
 */

import { StorageFactory } from '@shared/infrastructure/storage/storage-factory';
import { prisma } from '../lib/prisma';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.storage;

async function main() {
  const storage = StorageFactory.create();
  const args = process.argv.slice(2);
  const olderThanDays = args[0] ? parseInt(args[0]) : 7;

  if (isNaN(olderThanDays) || olderThanDays < 1) {
    logger.error('Invalid number of days - must be a positive integer', { days: olderThanDays });
    process.exit(1);
  }

  logger.info('Starting cleanup', { olderThanDays, timestamp: new Date().toISOString() });

  try {
    // Clean up generated documents
    logger.info('Step 1: Cleaning up generated documents');
    const generatedResult = await storage.cleanupOldFiles('generated', olderThanDays);
    logger.info('Generated files cleanup complete', { deleted: generatedResult.deleted });

    // Clean up temporary files
    logger.info('Step 2: Cleaning up temporary files');
    const tempResult = await storage.cleanupOldFiles('temp', olderThanDays);
    logger.info('Temporary files cleanup complete', { deleted: tempResult.deleted });

    // Clean up old database records
    logger.info('Step 3: Cleaning up old job records');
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
    logger.info('Job records cleanup complete', { deleted: deletedJobs.count });

    // Clean up orphaned notification logs
    logger.info('Step 4: Cleaning up old notification logs');
    const deletedLogs = await prisma.notificationLog.deleteMany({
      where: {
        sentAt: {
          lt: cutoffDate,
        },
      },
    });
    logger.info('Notification logs cleanup complete', { deleted: deletedLogs.count });

    // Summary
    const summary = {
      generatedFiles: generatedResult.deleted,
      temporaryFiles: tempResult.deleted,
      jobRecords: deletedJobs.count,
      notificationLogs: deletedLogs.count,
      total: generatedResult.deleted + tempResult.deleted + deletedJobs.count + deletedLogs.count,
    };
    logger.info('Cleanup completed successfully', { summary });
    process.exit(0);
  } catch (err) {
    logger.error('Cleanup failed', { error: err instanceof Error ? err.message : err });
    process.exit(1);
  }
}

main();
