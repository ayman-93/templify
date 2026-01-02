import { z } from 'zod';
import { loggers } from '@shared/utils/logger';

const logger = loggers.api;

/**
 * Environment configuration schema for Electron Desktop App
 * Simplified: No database URL (SQLite auto-created), no Redis, no S3
 */
const configSchema = z.object({
  // Storage (always local for desktop app)
  storage: z.object({
    uploadDir: z.string().default('./uploads'),
  }),

  // Application
  app: z.object({
    nodeEnv: z.enum(['development', 'production', 'test']),
  }),

  // Queue (in-process)
  queue: z.object({
    concurrency: z.number().int().positive().default(3),
    maxJobsPerMinute: z.number().int().positive().default(10),
  }),

  // Notifications (optional)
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
  const config: Config = {
    storage: {
      uploadDir: process.env.UPLOAD_DIR || './uploads',
    },
    app: {
      nodeEnv: (process.env.NODE_ENV || 'development') as 'development' | 'production' | 'test',
    },
    queue: {
      concurrency: parseInt(process.env.QUEUE_CONCURRENCY || '3', 10),
      maxJobsPerMinute: parseInt(process.env.QUEUE_MAX_JOBS_PER_MINUTE || '10', 10),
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
      sms: process.env.TWILIO_ACCOUNT_SID ? {
        provider: 'twilio' as const,
        apiKey: process.env.TWILIO_ACCOUNT_SID,
        apiSecret: process.env.TWILIO_AUTH_TOKEN,
        from: process.env.TWILIO_PHONE_NUMBER,
      } : undefined,
      whatsapp: process.env.TWILIO_WHATSAPP_NUMBER ? {
        apiKey: process.env.TWILIO_ACCOUNT_SID || '',
        phoneNumberId: process.env.TWILIO_WHATSAPP_NUMBER,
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

// Singleton instance
let configInstance: Config | null = null;

/**
 * Get application configuration (singleton)
 */
export function getConfig(): Config {
  if (!configInstance) {
    configInstance = loadConfig();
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
 * Reset config instance (useful for testing)
 */
export function resetConfig(): void {
  configInstance = null;
}
