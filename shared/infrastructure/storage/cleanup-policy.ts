/**
 * Cleanup Policy Configuration
 * Defines retention policies for different storage directories
 */

/**
 * Cleanup policy for a storage directory
 */
export interface CleanupPolicy {
  /** Directory type to apply policy to */
  directory: 'generated' | 'temp' | 'excel' | 'templates';

  /** Maximum age in days before files are eligible for cleanup */
  maxAgeDays: number;

  /** Maximum total size in MB before oldest files are removed */
  maxSizeMB: number;

  /** Minimum number of items to keep regardless of age/size */
  keepMinCount: number;

  /** Whether this policy is enabled */
  enabled: boolean;
}

/**
 * Cleanup result for tracking what was cleaned
 */
export interface CleanupResult {
  directory: string;
  filesDeleted: number;
  bytesFreed: number;
  errors: string[];
}

/**
 * Default cleanup policies for each directory type
 *
 * - temp: Aggressive cleanup (1 day, no minimum)
 * - generated: Moderate retention (30 days, keep at least 10)
 * - excel: Long retention (90 days, keep at least 5)
 * - templates: Very conservative (365 days, keep all by default)
 */
export const DEFAULT_CLEANUP_POLICIES: CleanupPolicy[] = [
  {
    directory: 'temp',
    maxAgeDays: 1,
    maxSizeMB: 500,
    keepMinCount: 0,
    enabled: true,
  },
  {
    directory: 'generated',
    maxAgeDays: 30,
    maxSizeMB: 5000,
    keepMinCount: 10,
    enabled: true,
  },
  {
    directory: 'excel',
    maxAgeDays: 90,
    maxSizeMB: 2000,
    keepMinCount: 5,
    enabled: true,
  },
  {
    directory: 'templates',
    maxAgeDays: 365,
    maxSizeMB: 1000,
    keepMinCount: 100, // Keep essentially all templates
    enabled: false, // Disabled by default - user data
  },
];

/**
 * Get policy for a specific directory
 */
export function getPolicyForDirectory(
  directory: CleanupPolicy['directory'],
  customPolicies?: CleanupPolicy[]
): CleanupPolicy | undefined {
  const policies = customPolicies || DEFAULT_CLEANUP_POLICIES;
  return policies.find((p) => p.directory === directory);
}

/**
 * Get all enabled policies
 */
export function getEnabledPolicies(customPolicies?: CleanupPolicy[]): CleanupPolicy[] {
  const policies = customPolicies || DEFAULT_CLEANUP_POLICIES;
  return policies.filter((p) => p.enabled);
}

/**
 * Calculate age cutoff date based on policy
 */
export function getAgeCutoffDate(policy: CleanupPolicy): Date {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - policy.maxAgeDays);
  return cutoff;
}

/**
 * Convert MB to bytes
 */
export function mbToBytes(mb: number): number {
  return mb * 1024 * 1024;
}

/**
 * Convert bytes to MB
 */
export function bytesToMb(bytes: number): number {
  return bytes / (1024 * 1024);
}
