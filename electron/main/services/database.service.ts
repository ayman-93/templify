/**
 * Database Service
 * Handles SQLite database initialization and lifecycle for Electron
 */
import { app } from 'electron';
import path from 'path';
import { existsSync, mkdirSync } from 'fs';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { setPrismaClient } from '../../../shared/lib/prisma';
import { loggers } from '../../../shared/utils/logger';

const logger = loggers.db;

// ============================================================================
// Embedded Migration SQL
// Using IF NOT EXISTS for idempotency - safe to run multiple times
// ============================================================================

const MIGRATION_SQL = `
-- Table: templates
CREATE TABLE IF NOT EXISTS "templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "filePath" TEXT NOT NULL,
    "placeholders" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- Table: mappings
CREATE TABLE IF NOT EXISTS "mappings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "mappingConfig" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "mappings_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "templates" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Table: notification_templates
CREATE TABLE IF NOT EXISTS "notification_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "templateId" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "greeting" TEXT,
    "placeholders" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "notification_templates_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "templates" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Table: channels
CREATE TABLE IF NOT EXISTS "channels" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "notificationTemplateId" TEXT NOT NULL,
    "channelType" TEXT NOT NULL,
    "config" TEXT NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "channels_notificationTemplateId_fkey" FOREIGN KEY ("notificationTemplateId") REFERENCES "notification_templates" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Table: excel_files
CREATE TABLE IF NOT EXISTS "excel_files" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "headerRowNumber" INTEGER NOT NULL DEFAULT 1,
    "totalRows" INTEGER NOT NULL,
    "totalColumns" INTEGER NOT NULL,
    "columns" TEXT NOT NULL DEFAULT '[]',
    "sheetNames" TEXT NOT NULL DEFAULT '[]',
    "fileSize" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- Table: generation_jobs
CREATE TABLE IF NOT EXISTS "generation_jobs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "templateId" TEXT NOT NULL,
    "mappingId" TEXT NOT NULL,
    "excelFilePath" TEXT NOT NULL,
    "excelFileId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "processedRows" INTEGER NOT NULL DEFAULT 0,
    "outputFiles" TEXT NOT NULL DEFAULT '[]',
    "errorMessage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    CONSTRAINT "generation_jobs_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "templates" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generation_jobs_mappingId_fkey" FOREIGN KEY ("mappingId") REFERENCES "mappings" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generation_jobs_excelFileId_fkey" FOREIGN KEY ("excelFileId") REFERENCES "excel_files" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Table: notification_logs
CREATE TABLE IF NOT EXISTS "notification_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "channelType" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "errorMessage" TEXT,
    "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notification_logs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "generation_jobs" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Table: generated_documents
CREATE TABLE IF NOT EXISTS "generated_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" INTEGER,
    "rowData" TEXT NOT NULL DEFAULT '{}',
    "generatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "generated_documents_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "generation_jobs" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Table: notification_queue
CREATE TABLE IF NOT EXISTS "notification_queue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "channelType" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "attachments" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "maxRetries" INTEGER NOT NULL DEFAULT 3,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" DATETIME,
    "nextRetryAt" DATETIME
);

-- Table: smtp_settings (user SMTP configuration)
CREATE TABLE IF NOT EXISTS "smtp_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL DEFAULT 'Default SMTP',
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL DEFAULT 587,
    "secure" BOOLEAN NOT NULL DEFAULT false,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "fromName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastTestedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- Table: email_templates (email sending templates)
CREATE TABLE IF NOT EXISTS "email_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- Indexes (use IF NOT EXISTS for idempotency)
CREATE INDEX IF NOT EXISTS "generated_documents_jobId_idx" ON "generated_documents"("jobId");
CREATE INDEX IF NOT EXISTS "generated_documents_jobId_rowIndex_idx" ON "generated_documents"("jobId", "rowIndex");
CREATE INDEX IF NOT EXISTS "notification_queue_status_idx" ON "notification_queue"("status");
CREATE INDEX IF NOT EXISTS "notification_queue_nextRetryAt_idx" ON "notification_queue"("nextRetryAt");

-- Alter generation_jobs for email tracking (will fail silently if columns exist)
ALTER TABLE "generation_jobs" ADD COLUMN "emailColumnName" TEXT;
ALTER TABLE "generation_jobs" ADD COLUMN "emailsSent" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "generation_jobs" ADD COLUMN "emailsFailed" INTEGER NOT NULL DEFAULT 0;

-- Alter mappings for communication fields (will fail silently if columns exist)
ALTER TABLE "mappings" ADD COLUMN "emailColumn" TEXT;
ALTER TABLE "mappings" ADD COLUMN "phoneColumn" TEXT;

-- Table: whatsapp_sessions (WhatsApp auth persistence)
CREATE TABLE IF NOT EXISTS "whatsapp_sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "phoneNumber" TEXT,
    "isConnected" BOOLEAN NOT NULL DEFAULT false,
    "lastConnectedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- Alter generation_jobs for WhatsApp tracking (will fail silently if columns exist)
ALTER TABLE "generation_jobs" ADD COLUMN "whatsappColumnName" TEXT;
ALTER TABLE "generation_jobs" ADD COLUMN "whatsappSent" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "generation_jobs" ADD COLUMN "whatsappFailed" INTEGER NOT NULL DEFAULT 0;

-- Table: storage_settings (custom storage paths)
CREATE TABLE IF NOT EXISTS "storage_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "templatesPath" TEXT,
    "excelPath" TEXT,
    "generatedPath" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
`;

/**
 * Run database migrations
 * Executes embedded SQL to create tables if they don't exist
 */
async function runMigrations(client: PrismaClient): Promise<void> {
  logger.info('Running database migrations...');

  // Remove comment lines first, then split by semicolon
  const sqlWithoutComments = MIGRATION_SQL
    .split('\n')
    .filter(line => !line.trim().startsWith('--'))
    .join('\n');

  const statements = sqlWithoutComments
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const statement of statements) {
    try {
      await client.$executeRawUnsafe(statement);
    } catch (error) {
      // Log but continue - some errors are expected (e.g., index/column already exists)
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (!errorMessage.includes('already exists') && !errorMessage.includes('duplicate column')) {
        logger.warn('Migration statement warning', { error: errorMessage });
      }
    }
  }

  logger.info('Database migrations complete');
}

let prismaClient: PrismaClient | null = null;

/**
 * Get the database file path in the app's user data directory
 */
function getDatabasePath(): string {
  const userDataPath = app.getPath('userData');
  const dbDir = path.join(userDataPath, 'data');

  // Ensure directory exists
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }

  return path.join(dbDir, 'templify.db');
}

/**
 * Initialize database connection
 * Sets up SQLite database in the app's user data directory using Prisma 7 driver adapter
 */
export async function initializeDatabase(): Promise<void> {
  const dbPath = getDatabasePath();

  logger.info('Initializing SQLite database', { path: dbPath });

  // Create Prisma adapter for better-sqlite3 (Prisma 7+)
  const adapter = new PrismaBetterSqlite3({ url: dbPath });

  // Create Prisma client with driver adapter
  prismaClient = new PrismaClient({ adapter });

  // Set the shared singleton so repositories can access it
  setPrismaClient(prismaClient);

  // Connect and run migrations
  try {
    await prismaClient.$connect();
    logger.info('Connected successfully');

    // Run embedded migrations to ensure all tables exist
    await runMigrations(prismaClient);
  } catch (error) {
    logger.error('Failed to initialize', { error });
    throw error;
  }
}

/**
 * Get the Prisma client instance
 * @throws Error if database not initialized
 */
export function getPrismaClient(): PrismaClient {
  if (!prismaClient) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return prismaClient;
}

/**
 * Close database connection gracefully
 */
export async function closeDatabase(): Promise<void> {
  if (prismaClient) {
    logger.info('Closing connection...');
    await prismaClient.$disconnect();
    prismaClient = null;
    logger.info('Connection closed');
  }
}

/**
 * Check if database is initialized
 */
export function isDatabaseInitialized(): boolean {
  return prismaClient !== null;
}

/**
 * Get the database file path (useful for backup/restore)
 */
export function getDatabaseFilePath(): string {
  return getDatabasePath();
}
