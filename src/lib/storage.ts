import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

// Storage configuration
const STORAGE_TYPE = process.env.STORAGE_TYPE || 'local';
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// S3/R2/MinIO configuration
const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'auto',
  endpoint: process.env.S3_ENDPOINT, // For Cloudflare R2 or MinIO
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
  // CRITICAL: Required for MinIO and S3-compatible services
  // Forces path-style URLs: http://localhost:9000/bucket/key
  // Instead of virtual-hosted-style: http://bucket.localhost:9000/key
  forcePathStyle: true,
});

const BUCKET_NAME = process.env.AWS_S3_BUCKET || '';

export interface UploadResult {
  success: boolean;
  url?: string;
  key?: string;
  error?: string;
}

export interface DownloadUrlResult {
  success: boolean;
  url?: string;
  error?: string;
}

/**
 * Upload file to storage (local or S3/R2)
 */
export async function uploadFile(
  localPath: string,
  storageKey: string,
  contentType?: string
): Promise<UploadResult> {
  console.log(`[Storage] uploadFile called - Type: ${STORAGE_TYPE}, LocalPath: ${localPath}, Key: ${storageKey}`);

  if (STORAGE_TYPE === 'local') {
    // For local storage, file is already saved
    console.log(`[Storage] Using local storage, file already at: ${localPath}`);
    return {
      success: true,
      url: localPath,
      key: storageKey,
    };
  }

  // Upload to S3/R2
  try {
    if (!existsSync(localPath)) {
      console.error(`[Storage] File does not exist at path: ${localPath}`);
      return {
        success: false,
        error: 'File does not exist',
      };
    }

    console.log(`[Storage] Reading file from: ${localPath}`);
    const fileBuffer = await readFile(localPath);
    console.log(`[Storage] File read successfully, size: ${fileBuffer.length} bytes`);

    console.log(`[Storage] Uploading to S3 - Bucket: ${BUCKET_NAME}, Key: ${storageKey}, Endpoint: ${process.env.S3_ENDPOINT}`);
    await s3Client.send(
      new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: storageKey,
        Body: fileBuffer,
        ContentType: contentType || 'application/octet-stream',
      })
    );

    const s3Url = `s3://${BUCKET_NAME}/${storageKey}`;
    console.log(`[Storage] Upload successful, S3 URL: ${s3Url}`);
    return {
      success: true,
      url: s3Url,
      key: storageKey,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Upload failed';
    console.error(`[Storage] Upload failed:`, error);
    return {
      success: false,
      error: errorMsg,
    };
  }
}

/**
 * Upload multiple files to storage
 */
export async function uploadMultipleFiles(
  files: Array<{ localPath: string; storageKey: string; contentType?: string }>
): Promise<{
  success: boolean;
  results: UploadResult[];
  errors: number;
}> {
  const results: UploadResult[] = [];

  for (const file of files) {
    const result = await uploadFile(
      file.localPath,
      file.storageKey,
      file.contentType
    );
    results.push(result);
  }

  const errors = results.filter((r) => !r.success).length;

  return {
    success: errors === 0,
    results,
    errors,
  };
}

/**
 * Download file from storage to local path
 */
export async function downloadFile(
  storageUrl: string,
  localPath: string
): Promise<{ success: boolean; error?: string }> {
  console.log(`[Storage] downloadFile called - Type: ${STORAGE_TYPE}, URL: ${storageUrl}, LocalPath: ${localPath}`);

  try {
    // Parse storage URL to extract key
    // Format: s3://bucket/key or local path
    let storageKey: string;

    if (storageUrl.startsWith('s3://')) {
      // Extract key from S3 URL: s3://bucket/path/to/file
      const urlParts = storageUrl.replace('s3://', '').split('/');
      urlParts.shift(); // Remove bucket name
      storageKey = urlParts.join('/');
      console.log(`[Storage] Parsed S3 URL, extracted key: ${storageKey}`);
    } else if (storageUrl.startsWith('http://') || storageUrl.startsWith('https://')) {
      // Extract key from HTTP URL
      const url = new URL(storageUrl);
      storageKey = url.pathname.startsWith('/') ? url.pathname.substring(1) : url.pathname;
      // Remove bucket name if present
      if (storageKey.startsWith(BUCKET_NAME + '/')) {
        storageKey = storageKey.substring(BUCKET_NAME.length + 1);
      }
      console.log(`[Storage] Parsed HTTP URL, extracted key: ${storageKey}`);
    } else {
      // Already a local path or storage key
      storageKey = storageUrl;
      console.log(`[Storage] Using direct path/key: ${storageKey}`);
    }

    if (STORAGE_TYPE === 'local') {
      // For local storage, the storageKey is the relative path
      const sourcePath = path.join(UPLOAD_DIR, storageKey);
      console.log(`[Storage] Local mode, source path: ${sourcePath}`);

      if (!existsSync(sourcePath)) {
        console.error(`[Storage] Source file not found: ${sourcePath}`);
        return { success: false, error: 'Source file not found' };
      }

      // If source and destination are the same, no need to copy
      if (path.resolve(sourcePath) === path.resolve(localPath)) {
        console.log(`[Storage] Source and destination are the same, skipping copy`);
        return { success: true };
      }

      // Copy file to local path
      const fs = await import('fs/promises');
      await fs.mkdir(path.dirname(localPath), { recursive: true });
      await fs.copyFile(sourcePath, localPath);
      console.log(`[Storage] File copied successfully to: ${localPath}`);

      return { success: true };
    }

    // Download from S3
    console.log(`[Storage] Downloading from S3 - Bucket: ${BUCKET_NAME}, Key: ${storageKey}, Endpoint: ${process.env.S3_ENDPOINT}`);
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: storageKey,
    });

    const response = await s3Client.send(command);

    if (!response.Body) {
      console.error(`[Storage] No file content in S3 response`);
      return { success: false, error: 'No file content in response' };
    }

    console.log(`[Storage] S3 response received, writing to local file...`);

    // Ensure directory exists
    const fs = await import('fs/promises');
    await fs.mkdir(path.dirname(localPath), { recursive: true });

    // Write stream to file
    const chunks: Uint8Array[] = [];
    // AWS SDK S3 Body stream type is not fully typed in all environments
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for await (const chunk of response.Body as any) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    await fs.writeFile(localPath, buffer);

    console.log(`[Storage] Download successful, file saved to: ${localPath}, size: ${buffer.length} bytes`);
    return { success: true };
  } catch (error) {
    console.error('[Storage] Download error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get signed download URL (for S3/R2)
 */
export async function getDownloadUrl(
  storageKey: string,
  expiresIn: number = 3600 // 1 hour default
): Promise<DownloadUrlResult> {
  if (STORAGE_TYPE === 'local') {
    // For local storage, return API endpoint
    return {
      success: true,
      url: `/api/storage/download?key=${encodeURIComponent(storageKey)}`,
    };
  }

  // Generate signed URL for S3/R2
  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: storageKey,
    });

    const url = await getSignedUrl(s3Client, command, { expiresIn });

    return {
      success: true,
      url,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate URL',
    };
  }
}

/**
 * Extract storage key from various URL formats
 * Handles: s3://bucket/key, http(s)://endpoint/bucket/key, or plain storage key
 */
export function extractStorageKey(urlOrKey: string): string {
  // Already a plain storage key (no protocol)
  if (!urlOrKey.startsWith('s3://') && !urlOrKey.startsWith('http://') && !urlOrKey.startsWith('https://')) {
    return urlOrKey;
  }

  // Extract key from S3 URL: s3://bucket/path/to/file
  if (urlOrKey.startsWith('s3://')) {
    const urlParts = urlOrKey.replace('s3://', '').split('/');
    urlParts.shift(); // Remove bucket name
    return urlParts.join('/');
  }

  // Extract key from HTTP URL
  if (urlOrKey.startsWith('http://') || urlOrKey.startsWith('https://')) {
    const url = new URL(urlOrKey);
    let storageKey = url.pathname.startsWith('/') ? url.pathname.substring(1) : url.pathname;

    // Remove bucket name if present in path-style URLs
    if (storageKey.startsWith(BUCKET_NAME + '/')) {
      storageKey = storageKey.substring(BUCKET_NAME.length + 1);
    }

    return storageKey;
  }

  return urlOrKey;
}

/**
 * Delete file from storage
 * Accepts storage key, S3 URL, or local file path
 */
export async function deleteFile(urlOrKey: string): Promise<boolean> {
  if (STORAGE_TYPE === 'local') {
    // For local storage, delete from disk
    const fs = await import('fs/promises');

    // Extract the key/path from potential URL
    let filePath: string;
    if (urlOrKey.startsWith('s3://') || urlOrKey.startsWith('http://') || urlOrKey.startsWith('https://')) {
      // If it's a URL but we're in local mode, extract the key
      filePath = path.join(UPLOAD_DIR, extractStorageKey(urlOrKey));
    } else if (urlOrKey.startsWith(UPLOAD_DIR)) {
      // Already an absolute path
      filePath = urlOrKey;
    } else {
      // Relative path/key
      filePath = path.join(UPLOAD_DIR, urlOrKey);
    }

    try {
      if (existsSync(filePath)) {
        await fs.unlink(filePath);
      }
      return true;
    } catch {
      return false;
    }
  }

  // Delete from S3/R2
  try {
    const storageKey = extractStorageKey(urlOrKey);
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: BUCKET_NAME,
        Key: storageKey,
      })
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete multiple files from storage
 */
export async function deleteMultipleFiles(
  storageKeys: string[]
): Promise<{ success: boolean; deleted: number; failed: number }> {
  let deleted = 0;
  let failed = 0;

  for (const key of storageKeys) {
    const result = await deleteFile(key);
    if (result) {
      deleted++;
    } else {
      failed++;
    }
  }

  return {
    success: failed === 0,
    deleted,
    failed,
  };
}

/**
 * List files in storage directory
 */
export async function listFiles(
  prefix: string
): Promise<{ success: boolean; files: string[]; error?: string }> {
  if (STORAGE_TYPE === 'local') {
    // For local storage, list directory
    try {
      const fs = await import('fs/promises');
      const dirPath = path.join(UPLOAD_DIR, prefix);

      if (!existsSync(dirPath)) {
        return { success: true, files: [] };
      }

      const files = await fs.readdir(dirPath);
      return {
        success: true,
        files: files.map((f) => path.join(prefix, f)),
      };
    } catch (error) {
      return {
        success: false,
        files: [],
        error: error instanceof Error ? error.message : 'Failed to list files',
      };
    }
  }

  // List from S3/R2
  try {
    const response = await s3Client.send(
      new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: prefix,
      })
    );

    const files = response.Contents?.map((obj) => obj.Key || '') || [];

    return {
      success: true,
      files,
    };
  } catch (error) {
    return {
      success: false,
      files: [],
      error: error instanceof Error ? error.message : 'Failed to list files',
    };
  }
}

/**
 * Clean up old files (older than specified days)
 */
export async function cleanupOldFiles(
  directory: string,
  olderThanDays: number = 7
): Promise<{ success: boolean; deleted: number }> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

  if (STORAGE_TYPE === 'local') {
    // For local storage, check file modification time
    try {
      const fs = await import('fs/promises');
      const dirPath = path.join(UPLOAD_DIR, directory);

      if (!existsSync(dirPath)) {
        return { success: true, deleted: 0 };
      }

      const files = await fs.readdir(dirPath);
      let deleted = 0;

      for (const file of files) {
        const filePath = path.join(dirPath, file);
        const stats = await fs.stat(filePath);

        if (stats.mtime < cutoffDate) {
          await fs.unlink(filePath);
          deleted++;
        }
      }

      return { success: true, deleted };
    } catch {
      return { success: false, deleted: 0 };
    }
  }

  // For S3/R2, check LastModified
  try {
    const response = await s3Client.send(
      new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: directory,
      })
    );

    const filesToDelete =
      response.Contents?.filter(
        (obj) => obj.LastModified && obj.LastModified < cutoffDate
      ) || [];

    for (const file of filesToDelete) {
      if (file.Key) {
        await deleteFile(file.Key);
      }
    }

    return { success: true, deleted: filesToDelete.length };
  } catch {
    return { success: false, deleted: 0 };
  }
}

/**
 * Get storage type
 */
export function getStorageType(): 'local' | 's3' {
  return STORAGE_TYPE === 'local' ? 'local' : 's3';
}

/**
 * Check if storage is configured
 */
export function isStorageConfigured(): boolean {
  if (STORAGE_TYPE === 'local') {
    return true;
  }

  return !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.AWS_S3_BUCKET
  );
}

/**
 * Test S3/MinIO connection and bucket access
 */
export async function testStorageConnection(): Promise<{
  success: boolean;
  error?: string;
}> {
  if (STORAGE_TYPE === 'local') {
    return { success: true };
  }

  if (!isStorageConfigured()) {
    return {
      success: false,
      error: 'S3 storage not configured. Missing credentials or bucket name.',
    };
  }

  try {
    // Test bucket access
    await s3Client.send(
      new HeadBucketCommand({
        Bucket: BUCKET_NAME,
      })
    );

    return { success: true };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';

    if (errorMessage.includes('does not exist')) {
      return {
        success: false,
        error: `Bucket "${BUCKET_NAME}" does not exist. Please create it first or check your configuration.`,
      };
    }

    if (errorMessage.includes('Forbidden') || errorMessage.includes('Access Denied')) {
      return {
        success: false,
        error: `Access denied to bucket "${BUCKET_NAME}". Check your credentials and permissions.`,
      };
    }

    return {
      success: false,
      error: `Failed to connect to S3: ${errorMessage}`,
    };
  }
}
