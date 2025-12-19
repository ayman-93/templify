import { IStorageProvider } from '@shared/core/interfaces/storage-provider.interface';
import { S3StorageAdapter, S3StorageConfig } from './adapters/s3-storage.adapter';
import { LocalStorageAdapter } from './adapters/local-storage.adapter';
import { getConfig } from '@shared/shared/config';
import { getStoragePaths, ensureStorageDirectories } from '@shared/shared/utils/app-paths';

/**
 * Storage factory options
 */
export interface StorageFactoryOptions {
  // S3 options
  bucket?: string;
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;

  // Local storage options
  uploadDir?: string;
}

/**
 * Type guard to check if options are S3-specific
 */
function isS3Options(options: StorageFactoryOptions): options is S3StorageConfig {
  return !!(options.bucket && options.region);
}

/**
 * Storage Factory
 * Creates appropriate storage provider based on configuration
 * Implements Factory Pattern for clean dependency management
 *
 * For Electron desktop apps, defaults to local storage using app data paths.
 * S3 support is retained for optional cloud backup functionality.
 */
export class StorageFactory {
  private static instance: IStorageProvider | null = null;

  /**
   * Create storage provider based on configuration
   * Singleton pattern to reuse connections
   *
   * For desktop apps:
   * - Defaults to local storage
   * - Uses app-specific data paths (%APPDATA%/Templify, etc.)
   * - Ensures all storage directories exist
   */
  static create(): IStorageProvider {
    if (this.instance) {
      return this.instance;
    }

    const config = getConfig();

    switch (config.storage.type) {
      case 's3':
        if (!config.storage.s3) {
          throw new Error('S3 configuration is missing');
        }
        this.instance = new S3StorageAdapter({
          bucket: config.storage.s3.bucket!,
          region: config.storage.s3.region!,
          endpoint: config.storage.s3.endpoint,
          accessKeyId: config.storage.s3.accessKeyId,
          secretAccessKey: config.storage.s3.secretAccessKey,
        });
        break;

      case 'local':
      default:
        // For desktop apps, use app-specific storage paths
        // Fall back to config.storage.uploadDir or app paths
        const storagePaths = getStoragePaths();
        const uploadDir = config.storage.uploadDir || storagePaths.storage;

        // Ensure all storage directories exist
        ensureStorageDirectories();

        this.instance = new LocalStorageAdapter(uploadDir);
        break;
    }

    return this.instance;
  }

  /**
   * Create a new instance (useful for testing)
   */
  static createNew(type: 'local' | 's3', options?: StorageFactoryOptions): IStorageProvider {
    const config = getConfig();

    switch (type) {
      case 's3':
        if (options && isS3Options(options)) {
          return new S3StorageAdapter(options);
        }

        if (!config.storage.s3?.bucket || !config.storage.s3?.region) {
          throw new Error('S3 configuration is incomplete: bucket and region are required');
        }

        return new S3StorageAdapter({
          bucket: config.storage.s3.bucket,
          region: config.storage.s3.region,
          endpoint: config.storage.s3.endpoint,
          accessKeyId: config.storage.s3.accessKeyId,
          secretAccessKey: config.storage.s3.secretAccessKey,
        });

      case 'local':
      default: {
        // Use app paths as default for local storage
        const storagePaths = getStoragePaths();
        const uploadDir = options?.uploadDir || config.storage.uploadDir || storagePaths.storage;
        ensureStorageDirectories();
        return new LocalStorageAdapter(uploadDir);
      }
    }
  }

  /**
   * Get the current storage instance (if created)
   */
  static getInstance(): IStorageProvider | null {
    return this.instance;
  }

  /**
   * Get local storage adapter with app paths
   * Convenience method for direct local storage access
   */
  static getLocalStorage(): LocalStorageAdapter {
    const storagePaths = getStoragePaths();
    ensureStorageDirectories();
    return new LocalStorageAdapter(storagePaths.storage);
  }

  /**
   * Reset singleton instance (useful for testing)
   */
  static reset(): void {
    this.instance = null;
  }
}
