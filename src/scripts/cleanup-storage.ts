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

import { cleanupOldFiles } from '../lib/storage';
import { prisma } from '../lib/prisma';

async function main() {
  const args = process.argv.slice(2);
  const olderThanDays = args[0] ? parseInt(args[0]) : 7;

  if (isNaN(olderThanDays) || olderThanDays < 1) {
    console.error('Error: Invalid number of days. Must be a positive integer.');
    process.exit(1);
  }

  console.log(`Starting cleanup for files older than ${olderThanDays} days...`);
  console.log(`Timestamp: ${new Date().toISOString()}`);

  try {
    // Clean up generated documents
    console.log('\n1. Cleaning up generated documents...');
    const generatedResult = await cleanupOldFiles('generated', olderThanDays);
    console.log(`   ✓ Deleted ${generatedResult.deleted} generated files`);

    // Clean up temporary files
    console.log('\n2. Cleaning up temporary files...');
    const tempResult = await cleanupOldFiles('temp', olderThanDays);
    console.log(`   ✓ Deleted ${tempResult.deleted} temporary files`);

    // Clean up old database records
    console.log('\n3. Cleaning up old job records...');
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
    console.log(`   ✓ Deleted ${deletedJobs.count} job records`);

    // Clean up orphaned notification logs
    console.log('\n4. Cleaning up old notification logs...');
    const deletedLogs = await prisma.notificationLog.deleteMany({
      where: {
        sentAt: {
          lt: cutoffDate,
        },
      },
    });
    console.log(`   ✓ Deleted ${deletedLogs.count} notification logs`);

    // Summary
    console.log('\n═══════════════════════════════════════');
    console.log('Cleanup Summary:');
    console.log(`  • Generated files: ${generatedResult.deleted}`);
    console.log(`  • Temporary files: ${tempResult.deleted}`);
    console.log(`  • Job records: ${deletedJobs.count}`);
    console.log(`  • Notification logs: ${deletedLogs.count}`);
    console.log(`  • Total items cleaned: ${generatedResult.deleted + tempResult.deleted + deletedJobs.count + deletedLogs.count}`);
    console.log('═══════════════════════════════════════\n');

    console.log('✓ Cleanup completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('\n✗ Cleanup failed:', error);
    process.exit(1);
  }
}

main();
