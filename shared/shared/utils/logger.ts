/**
 * Logger Service
 *
 * Centralized logging service with environment-aware log levels.
 * Provides structured logging with contextual tagging.
 *
 * Features:
 * - Log levels: debug, info, warn, error
 * - Environment-aware (debug suppressed in production)
 * - Contextual tagging for easy filtering
 * - Structured data logging
 * - Desktop-app ready (Electron IPC compatible)
 *
 * @example
 * ```typescript
 * import { logger, createLogger } from '@shared/shared/utils/logger';
 *
 * // Use default logger
 * logger.info('Application started');
 *
 * // Create contextual logger
 * const storageLogger = createLogger('Storage');
 * storageLogger.debug('Upload started', { file: 'doc.docx' });
 * ```
 */

// ============================================================================
// Types
// ============================================================================

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  context?: string;
  message: string;
  data?: Record<string, unknown>;
  timestamp: string;
}

export interface LoggerOptions {
  context?: string;
  minLevel?: LogLevel;
}

export interface ILogger {
  debug(message: string, data?: Record<string, unknown>): void;
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
}

// ============================================================================
// Log Level Configuration
// ============================================================================

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

/**
 * Check if running in Node.js environment (vs browser)
 */
function isNodeEnvironment(): boolean {
  return typeof process !== 'undefined' &&
         process.versions != null &&
         process.versions.node != null;
}

/**
 * Get environment name (browser-safe)
 */
function getEnvironment(): string {
  if (isNodeEnvironment()) {
    return process.env.NODE_ENV || 'development';
  }
  // In browser context, default to development
  // Production builds will be minified anyway
  return 'development';
}

/**
 * Get log level from environment (browser-safe)
 */
function getLogLevelFromEnv(): LogLevel | undefined {
  if (isNodeEnvironment()) {
    return process.env.LOG_LEVEL as LogLevel | undefined;
  }
  // In browser context, no override available
  return undefined;
}

/**
 * Get minimum log level based on environment
 */
function getDefaultMinLevel(): LogLevel {
  const env = getEnvironment();
  const logLevel = getLogLevelFromEnv();

  // Allow override via env var
  if (logLevel && LOG_LEVEL_PRIORITY[logLevel] !== undefined) {
    return logLevel;
  }

  // Default levels by environment
  switch (env) {
    case 'production':
      return 'info';
    case 'test':
      return 'warn';
    default:
      return 'debug';
  }
}

/**
 * Check if a log level should be output
 */
function shouldLog(level: LogLevel, minLevel: LogLevel): boolean {
  return LOG_LEVEL_PRIORITY[level] >= LOG_LEVEL_PRIORITY[minLevel];
}

// ============================================================================
// Logger Implementation
// ============================================================================

/**
 * Logger class with contextual tagging and structured logging
 */
class Logger implements ILogger {
  private readonly context?: string;
  private readonly minLevel: LogLevel;

  constructor(options: LoggerOptions = {}) {
    this.context = options.context;
    this.minLevel = options.minLevel ?? getDefaultMinLevel();
  }

  /**
   * Format log entry for output
   */
  private formatEntry(entry: LogEntry): string {
    const parts: string[] = [];

    // Timestamp in ISO format
    parts.push(`[${entry.timestamp}]`);

    // Log level (uppercase, padded)
    parts.push(`[${entry.level.toUpperCase().padEnd(5)}]`);

    // Context tag if present
    if (entry.context) {
      parts.push(`[${entry.context}]`);
    }

    // Message
    parts.push(entry.message);

    // Structured data
    if (entry.data && Object.keys(entry.data).length > 0) {
      parts.push(JSON.stringify(entry.data));
    }

    return parts.join(' ');
  }

  /**
   * Core logging method
   */
  private log(level: LogLevel, message: string, data?: Record<string, unknown>): void {
    if (!shouldLog(level, this.minLevel)) {
      return;
    }

    const entry: LogEntry = {
      level,
      context: this.context,
      message,
      data,
      timestamp: new Date().toISOString(),
    };

    const formatted = this.formatEntry(entry);

    // Output to appropriate console method
    switch (level) {
      case 'debug':
        console.debug(formatted);
        break;
      case 'info':
        console.info(formatted);
        break;
      case 'warn':
        console.warn(formatted);
        break;
      case 'error':
        console.error(formatted);
        break;
    }
  }

  /**
   * Log debug message (suppressed in production)
   */
  debug(message: string, data?: Record<string, unknown>): void {
    this.log('debug', message, data);
  }

  /**
   * Log info message
   */
  info(message: string, data?: Record<string, unknown>): void {
    this.log('info', message, data);
  }

  /**
   * Log warning message
   */
  warn(message: string, data?: Record<string, unknown>): void {
    this.log('warn', message, data);
  }

  /**
   * Log error message
   */
  error(message: string, data?: Record<string, unknown>): void {
    this.log('error', message, data);
  }

  /**
   * Create a child logger with a specific context
   */
  child(context: string): Logger {
    const fullContext = this.context ? `${this.context}:${context}` : context;
    return new Logger({
      context: fullContext,
      minLevel: this.minLevel,
    });
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a logger with optional context
 *
 * @param context - Optional context tag for log filtering
 * @param options - Optional logger configuration
 * @returns Logger instance
 *
 * @example
 * ```typescript
 * const storageLogger = createLogger('Storage');
 * storageLogger.info('File uploaded', { path: '/uploads/doc.docx' });
 * // Output: [2024-01-15T10:30:00.000Z] [INFO ] [Storage] File uploaded {"path":"/uploads/doc.docx"}
 * ```
 */
export function createLogger(context?: string, options?: Omit<LoggerOptions, 'context'>): ILogger {
  return new Logger({ ...options, context });
}

// ============================================================================
// Default Logger Instance
// ============================================================================

/**
 * Default logger instance for general use
 *
 * @example
 * ```typescript
 * import { logger } from '@shared/shared/utils/logger';
 *
 * logger.info('Application started');
 * logger.error('Operation failed', { error: 'Connection refused' });
 * ```
 */
export const logger = createLogger();

// ============================================================================
// Pre-configured Context Loggers
// ============================================================================

/**
 * Pre-configured loggers for common contexts
 * Use these for consistent logging across the application
 */
export const loggers = {
  api: createLogger('API'),
  storage: createLogger('Storage'),
  worker: createLogger('Worker'),
  queue: createLogger('Queue'),
  pdf: createLogger('PDF'),
  excel: createLogger('Excel'),
  notification: createLogger('Notification'),
  ui: createLogger('UI'),
  generation: createLogger('Generation'),
  ipc: createLogger('IPC'),
  db: createLogger('Database'),
} as const;
