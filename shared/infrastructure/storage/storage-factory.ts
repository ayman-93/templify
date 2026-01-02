import { IStorageProvider } from '@shared/core/interfaces/storage-provider.interface';
import { LocalStorageAdapter } from './adapters/local-storage.adapter';
import { getConfig } from '@shared/config';
import { getStoragePaths, ensureStorageDirectories } from '@shared/utils/app-paths';

/**
 * Storage factory options
 */
export interface StorageFactoryOptions {
  // Local storage options
  uploadDir?: string;
}

/**
 * Storage Factory
 * Creates local storage provider for Electron desktop apps
 * Implements Factory Pattern for clean dependency management
 *
 * Uses app-specific data paths (%APPDATA%/Templify, etc.)
 */
export class StorageFactory {
  private static instance: IStorageProvider | null = null;

  /**
   * Create storage provider (local only for desktop app)
   * Singleton pattern to reuse connections
   *
   * Uses app-specific data paths (%APPDATA%/Templify, etc.)
   * Ensures all storage directories exist
   */
  static create(): IStorageProvider {
    if (this.instance) {
      return this.instance;
    }

    const config = getConfig();

    // For desktop apps, use app-specific storage paths
    const storagePaths = getStoragePaths();
    const uploadDir = config.storage.uploadDir || storagePaths.storage;

    // Ensure all storage directories exist
    ensureStorageDirectories();

    this.instance = new LocalStorageAdapter(uploadDir);

    return this.instance;
  }

  /**
   * Create a new instance (useful for testing)
   */
  static createNew(options?: StorageFactoryOptions): IStorageProvider {
    const config = getConfig();
    const storagePaths = getStoragePaths();
    const uploadDir = options?.uploadDir || config.storage.uploadDir || storagePaths.storage;
    ensureStorageDirectories();
    return new LocalStorageAdapter(uploadDir);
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
