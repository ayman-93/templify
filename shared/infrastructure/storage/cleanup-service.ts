/**
 * Cleanup Service
 * Manages automatic cleanup of storage directories based on policies
 */
import { existsSync, statSync, readdirSync, unlinkSync, rmSync } from 'fs';
import path from 'path';
import { getStoragePaths, StoragePaths } from '@shared/shared/utils/app-paths';
import {
  CleanupPolicy,
  CleanupResult,
  DEFAULT_CLEANUP_POLICIES,
  getEnabledPolicies,
  getAgeCutoffDate,
  mbToBytes,
  bytesToMb,
} from './cleanup-policy';

/**
 * File info for cleanup decisions
 */
interface FileInfo {
  path: string;
  name: string;
  size: number;
  mtime: Date;
  isDirectory: boolean;
}

/**
 * Cleanup Service
 * Handles automatic cleanup of storage directories
 */
export class CleanupService {
  private paths: StoragePaths;
  private policies: CleanupPolicy[];

  constructor(customPolicies?: CleanupPolicy[]) {
    this.paths = getStoragePaths();
    this.policies = customPolicies || DEFAULT_CLEANUP_POLICIES;
  }

  /**
   * Run cleanup for all enabled policies
   */
  async runCleanup(): Promise<CleanupResult[]> {
    const results: CleanupResult[] = [];
    const enabledPolicies = getEnabledPolicies(this.policies);

    for (const policy of enabledPolicies) {
      try {
        const result = await this.cleanupDirectory(policy);
        results.push(result);
      } catch (error) {
        results.push({
          directory: policy.directory,
          filesDeleted: 0,
          bytesFreed: 0,
          errors: [error instanceof Error ? error.message : 'Unknown error'],
        });
      }
    }

    return results;
  }

  /**
   * Cleanup a specific directory based on policy
   */
  async cleanupDirectory(policy: CleanupPolicy): Promise<CleanupResult> {
    const directoryPath = this.getDirectoryPath(policy.directory);
    const result: CleanupResult = {
      directory: policy.directory,
      filesDeleted: 0,
      bytesFreed: 0,
      errors: [],
    };

    if (!existsSync(directoryPath)) {
      return result;
    }

    try {
      // Get all files/directories with metadata
      const items = this.getDirectoryContents(directoryPath);

      if (items.length === 0) {
        return result;
      }

      // Sort by modification time (oldest first)
      items.sort((a, b) => a.mtime.getTime() - b.mtime.getTime());

      // Calculate total size
      const totalSize = items.reduce((sum, item) => sum + item.size, 0);

      // Determine which items to delete
      const itemsToDelete = this.selectItemsForDeletion(items, policy, totalSize);

      // Delete selected items
      for (const item of itemsToDelete) {
        try {
          if (item.isDirectory) {
            rmSync(item.path, { recursive: true, force: true });
          } else {
            unlinkSync(item.path);
          }
          result.filesDeleted++;
          result.bytesFreed += item.size;
        } catch (error) {
          result.errors.push(
            `Failed to delete ${item.name}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }
    } catch (error) {
      result.errors.push(
        `Failed to process directory: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }

    return result;
  }

  /**
   * Clean all temporary files (called on app startup)
   */
  async cleanupAllTemp(): Promise<CleanupResult> {
    const tempPath = this.paths.temp;
    const result: CleanupResult = {
      directory: 'temp',
      filesDeleted: 0,
      bytesFreed: 0,
      errors: [],
    };

    if (!existsSync(tempPath)) {
      return result;
    }

    try {
      const items = this.getDirectoryContents(tempPath);

      for (const item of items) {
        try {
          if (item.isDirectory) {
            rmSync(item.path, { recursive: true, force: true });
          } else {
            unlinkSync(item.path);
          }
          result.filesDeleted++;
          result.bytesFreed += item.size;
        } catch (error) {
          result.errors.push(
            `Failed to delete ${item.name}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }
    } catch (error) {
      result.errors.push(
        `Failed to cleanup temp: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }

    return result;
  }

  /**
   * Get storage statistics
   */
  getStorageStats(): Record<string, { count: number; sizeBytes: number; sizeMB: number }> {
    const stats: Record<string, { count: number; sizeBytes: number; sizeMB: number }> = {};

    const directories: Array<CleanupPolicy['directory']> = [
      'templates',
      'excel',
      'generated',
      'temp',
    ];

    for (const dir of directories) {
      const dirPath = this.getDirectoryPath(dir);

      if (!existsSync(dirPath)) {
        stats[dir] = { count: 0, sizeBytes: 0, sizeMB: 0 };
        continue;
      }

      const items = this.getDirectoryContents(dirPath);
      const totalSize = items.reduce((sum, item) => sum + item.size, 0);

      stats[dir] = {
        count: items.length,
        sizeBytes: totalSize,
        sizeMB: Math.round(bytesToMb(totalSize) * 100) / 100,
      };
    }

    return stats;
  }

  /**
   * Get directory path for a category
   */
  private getDirectoryPath(directory: CleanupPolicy['directory']): string {
    return this.paths[directory];
  }

  /**
   * Get contents of a directory with metadata
   */
  private getDirectoryContents(dirPath: string): FileInfo[] {
    const items: FileInfo[] = [];

    try {
      const entries = readdirSync(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        try {
          const stats = statSync(fullPath);
          const size = entry.isDirectory()
            ? this.getDirectorySize(fullPath)
            : stats.size;

          items.push({
            path: fullPath,
            name: entry.name,
            size,
            mtime: stats.mtime,
            isDirectory: entry.isDirectory(),
          });
        } catch {
          // Skip items we can't stat
        }
      }
    } catch {
      // Return empty array if we can't read directory
    }

    return items;
  }

  /**
   * Calculate total size of a directory recursively
   */
  private getDirectorySize(dirPath: string): number {
    let totalSize = 0;

    try {
      const entries = readdirSync(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        try {
          if (entry.isDirectory()) {
            totalSize += this.getDirectorySize(fullPath);
          } else {
            totalSize += statSync(fullPath).size;
          }
        } catch {
          // Skip items we can't stat
        }
      }
    } catch {
      // Return 0 if we can't read directory
    }

    return totalSize;
  }

  /**
   * Select items for deletion based on policy
   */
  private selectItemsForDeletion(
    items: FileInfo[],
    policy: CleanupPolicy,
    totalSize: number
  ): FileInfo[] {
    const toDelete: FileInfo[] = [];
    const cutoffDate = getAgeCutoffDate(policy);
    const maxSizeBytes = mbToBytes(policy.maxSizeMB);

    // Items are already sorted oldest first
    let currentSize = totalSize;
    let remainingCount = items.length;

    for (const item of items) {
      // Ensure we keep minimum count
      if (remainingCount <= policy.keepMinCount) {
        break;
      }

      // Check if item should be deleted
      const isOld = item.mtime < cutoffDate;
      const isOverSize = currentSize > maxSizeBytes;

      if (isOld || isOverSize) {
        toDelete.push(item);
        currentSize -= item.size;
        remainingCount--;
      }
    }

    return toDelete;
  }
}

/**
 * Create and export singleton instance
 */
let cleanupServiceInstance: CleanupService | null = null;

export function getCleanupService(customPolicies?: CleanupPolicy[]): CleanupService {
  if (!cleanupServiceInstance) {
    cleanupServiceInstance = new CleanupService(customPolicies);
  }
  return cleanupServiceInstance;
}

/**
 * Run cleanup on app startup
 * Cleans all temp files and applies policies
 */
export async function runStartupCleanup(): Promise<CleanupResult[]> {
  const service = getCleanupService();

  // First, clean all temp files
  const tempResult = await service.cleanupAllTemp();

  // Then run policy-based cleanup
  const policyResults = await service.runCleanup();

  // Combine results (temp cleanup is already in policy results if enabled)
  // But we want to ensure temp is always cleaned on startup
  const hasTempInResults = policyResults.some((r) => r.directory === 'temp');

  if (!hasTempInResults) {
    return [tempResult, ...policyResults];
  }

  return policyResults;
}
