import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { readFile } from 'fs/promises';
import { BaseStorageAdapter } from '../base-storage.adapter';
import { UploadResult, DownloadResult, DeleteResult, FileReference } from '@/shared/types';
import { StorageError } from '@/shared/errors/app-error';

export interface S3StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

/**
 * S3 Storage Adapter
 * Supports AWS S3, Cloudflare R2, MinIO, and other S3-compatible services
 */
export class S3StorageAdapter extends BaseStorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: S3StorageConfig) {
    super();
    this.bucket = config.bucket;

    this.client = new S3Client({
      region: config.region || 'auto',
      endpoint: config.endpoint,
      credentials: config.accessKeyId && config.secretAccessKey ? {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      } : undefined,
      // CRITICAL: Required for MinIO and S3-compatible services
      // Forces path-style URLs: http://localhost:9000/bucket/key
      forcePathStyle: true,
    });
  }

  async upload(file: FileReference): Promise<UploadResult> {
    try {
      await this.ensureFileExists(file.localPath);

      const fileBuffer = await readFile(file.localPath);
      const storageKey = file.storageKey || file.localPath;

      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          Body: fileBuffer,
          ContentType: file.contentType || 'application/octet-stream',
        })
      );

      const s3Url = `s3://${this.bucket}/${storageKey}`;

      return {
        success: true,
        url: s3Url,
        key: storageKey,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      };
    }
  }

  async download(storageKey: string, localPath: string): Promise<DownloadResult> {
    try {
      const key = this.extractStorageKey(storageKey, this.bucket);

      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      const response = await this.client.send(command);

      if (!response.Body) {
        throw new StorageError('No file content in S3 response', 'download');
      }

      await this.ensureDirectoryExists(localPath);

      // Stream to buffer
      const chunks: Uint8Array[] = [];
      for await (const chunk of response.Body as any) {
        chunks.push(chunk);
      }
      const buffer = Buffer.concat(chunks);

      // Write to file
      const fs = await import('fs/promises');
      await fs.writeFile(localPath, buffer);

      return {
        success: true,
        localPath,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Download failed',
      };
    }
  }

  async delete(storageKey: string): Promise<DeleteResult> {
    try {
      const key = this.extractStorageKey(storageKey, this.bucket);

      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Delete failed',
      };
    }
  }

  async getDownloadUrl(storageKey: string, expiresIn: number = 3600): Promise<string> {
    try {
      const key = this.extractStorageKey(storageKey, this.bucket);

      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      return await getSignedUrl(this.client, command, { expiresIn });
    } catch (error) {
      throw new StorageError(
        'Failed to generate download URL',
        'download',
        error instanceof Error ? error : undefined
      );
    }
  }

  async listFiles(prefix: string): Promise<string[]> {
    try {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
        })
      );

      return response.Contents?.map((obj) => obj.Key || '') || [];
    } catch (error) {
      throw new StorageError(
        'Failed to list files',
        'list',
        error instanceof Error ? error : undefined
      );
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    try {
      const key = this.extractStorageKey(storageKey, this.bucket);

      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );

      return true;
    } catch (error) {
      return false;
    }
  }

  async getMetadata(storageKey: string): Promise<{ size: number; contentType?: string; lastModified?: Date }> {
    try {
      const key = this.extractStorageKey(storageKey, this.bucket);

      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );

      return {
        size: response.ContentLength || 0,
        contentType: response.ContentType,
        lastModified: response.LastModified,
      };
    } catch (error) {
      throw new StorageError(
        'Failed to get file metadata',
        'download',
        error instanceof Error ? error : undefined
      );
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.client.send(
        new HeadBucketCommand({
          Bucket: this.bucket,
        })
      );
      return true;
    } catch (error) {
      console.error('[S3Storage] Connection test failed:', error);
      return false;
    }
  }

  getType(): 's3' {
    return 's3';
  }
}
