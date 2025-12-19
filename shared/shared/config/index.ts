import { z } from 'zod';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.api;

/**
 * Environment configuration schema with validation
 */
const configSchema = z.object({
  // Database
  database: z.object({
    url: z.string().url('Invalid DATABASE_URL'),
  }),

  // Redis
  redis: z.object({
    url: z.string().url('Invalid REDIS_URL'),
  }),

  // Storage
  storage: z.object({
    type: z.enum(['local', 's3']),
    uploadDir: z.string().min(1),
    s3: z.object({
      accessKeyId: z.string().optional(),
      secretAccessKey: z.string().optional(),
      region: z.string().optional(),
      bucket: z.string().optional(),
      endpoint: z.string().optional(),
    }).optional(),
  }),

  // Application
  app: z.object({
    url: z.string().url('Invalid NEXT_PUBLIC_APP_URL'),
    nodeEnv: z.enum(['development', 'production', 'test']),
  }),

  // Queue
  queue: z.object({
    concurrency: z.number().int().positive().default(3),
    maxJobsPerMinute: z.number().int().positive().default(10),
  }),

  // Cleanup
  cleanup: z.object({
    apiToken: z.string().optional(),
  }),

  // Notifications
  notifications: z.object({
    email: z.object({
      host: z.string(),
      port: z.number(),
      secure: z.boolean().default(false),
      auth: z.object({
        user: z.string(),
        pass: z.string(),
      }),
      from: z.string(),
    }).optional(),
    sms: z.object({
      provider: z.enum(['twilio', 'nexmo']).optional(),
      apiKey: z.string(),
      apiSecret: z.string().optional(),
      from: z.string().optional(),
    }).optional(),
    whatsapp: z.object({
      apiKey: z.string(),
      phoneNumberId: z.string().optional(),
    }).optional(),
    retryPolicy: z.object({
      maxRetries: z.number().int().positive().default(3),
      backoffMs: z.number().int().positive().default(5000),
      backoffMultiplier: z.number().positive().default(2),
    }).optional(),
  }).optional(),
});

export type Config = z.infer<typeof configSchema>;

/**
 * Load and validate environment configuration
 */
function loadConfig(): Config {
  const storageType = (process.env.STORAGE_TYPE || 'local') as 'local' | 's3';

  const config: Config = {
    database: {
      url: process.env.DATABASE_URL || '',
    },
    redis: {
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    },
    storage: {
      type: storageType,
      uploadDir: process.env.UPLOAD_DIR || './uploads',
      s3: storageType === 's3' ? {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        region: process.env.AWS_REGION || 'auto',
        bucket: process.env.AWS_S3_BUCKET,
        endpoint: process.env.S3_ENDPOINT,
      } : undefined,
    },
    app: {
      url: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      nodeEnv: (process.env.NODE_ENV || 'development') as 'development' | 'production' | 'test',
    },
    queue: {
      concurrency: 3,
      maxJobsPerMinute: 10,
    },
    cleanup: {
      apiToken: process.env.CLEANUP_API_TOKEN,
    },
    notifications: {
      email: process.env.SMTP_HOST ? {
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER || '',
          pass: process.env.SMTP_PASS || '',
        },
        from: process.env.SMTP_FROM || '',
      } : undefined,
      sms: process.env.SMS_API_KEY ? {
        provider: (process.env.SMS_PROVIDER || 'twilio') as 'twilio' | 'nexmo',
        apiKey: process.env.SMS_API_KEY,
        apiSecret: process.env.SMS_API_SECRET,
        from: process.env.SMS_FROM,
      } : undefined,
      whatsapp: process.env.WHATSAPP_API_KEY ? {
        apiKey: process.env.WHATSAPP_API_KEY,
        phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
      } : undefined,
      retryPolicy: {
        maxRetries: parseInt(process.env.NOTIFICATION_MAX_RETRIES || '3', 10),
        backoffMs: parseInt(process.env.NOTIFICATION_BACKOFF_MS || '5000', 10),
        backoffMultiplier: parseFloat(process.env.NOTIFICATION_BACKOFF_MULTIPLIER || '2'),
      },
    },
  };

  // Validate configuration
  try {
    return configSchema.parse(config);
  } catch (error) {
    if (error instanceof z.ZodError) {
      logger.error('Configuration validation failed', {
        issues: error.issues.map((err) => ({
          path: err.path.join('.'),
          message: err.message,
        })),
      });
      throw new Error('Invalid configuration. Check environment variables.');
    }
    throw error;
  }
}

/**
 * Validate S3 configuration when storage type is s3
 */
function validateS3Config(config: Config): void {
  if (config.storage.type === 's3') {
    if (!config.storage.s3?.accessKeyId || !config.storage.s3?.secretAccessKey) {
      throw new Error('S3 storage requires AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY');
    }
    if (!config.storage.s3?.bucket) {
      throw new Error('S3 storage requires AWS_S3_BUCKET');
    }
  }
}

// Singleton instance
let configInstance: Config | null = null;

/**
 * Get application configuration (singleton)
 */
export function getConfig(): Config {
  if (!configInstance) {
    configInstance = loadConfig();
    validateS3Config(configInstance);
  }
  return configInstance;
}

/**
 * Check if running in production
 */
export function isProduction(): boolean {
  return getConfig().app.nodeEnv === 'production';
}

/**
 * Check if running in development
 */
export function isDevelopment(): boolean {
  return getConfig().app.nodeEnv === 'development';
}

/**
 * Check if running in test
 */
export function isTest(): boolean {
  return getConfig().app.nodeEnv === 'test';
}

/**
 * Get storage type
 */
export function getStorageType(): 'local' | 's3' {
  return getConfig().storage.type;
}

/**
 * Check if S3 storage is configured
 */
export function isS3Configured(): boolean {
  const config = getConfig();
  return config.storage.type === 's3' &&
         !!config.storage.s3?.accessKeyId &&
         !!config.storage.s3?.secretAccessKey &&
         !!config.storage.s3?.bucket;
}
