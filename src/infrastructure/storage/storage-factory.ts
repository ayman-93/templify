import { IStorageProvider } from '@/core/interfaces/storage-provider.interface';
import { S3StorageAdapter, S3StorageConfig } from './adapters/s3-storage.adapter';
import { LocalStorageAdapter } from './adapters/local-storage.adapter';
import { getConfig } from '@/shared/config';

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
 */
export class StorageFactory {
  private static instance: IStorageProvider | null = null;

  /**
   * Create storage provider based on configuration
   * Singleton pattern to reuse connections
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
        this.instance = new LocalStorageAdapter(config.storage.uploadDir);
        break;

      default:
        throw new Error(`Unsupported storage type: ${config.storage.type}`);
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
        return new LocalStorageAdapter(
          options?.uploadDir || config.storage.uploadDir
        );

      default:
        throw new Error(`Unsupported storage type: ${type}`);
    }
  }

  /**
   * Reset singleton instance (useful for testing)
   */
  static reset(): void {
    this.instance = null;
  }
}
