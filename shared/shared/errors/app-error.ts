/**
 * Base application error class
 * All custom errors should extend this class
 */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = 'INTERNAL_ERROR',
    public readonly isOperational: boolean = true,
    // Error details can contain various diagnostic information of different types
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public readonly details?: Record<string, any>
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
    Object.setPrototypeOf(this, AppError.prototype);
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      details: this.details,
      ...(process.env.NODE_ENV === 'development' && { stack: this.stack }),
    };
  }
}

/**
 * Validation error for invalid input data
 */
export class ValidationError extends AppError {
  constructor(
    message: string,
    public readonly errors?: Record<string, string[]>
  ) {
    super(message, 400, 'VALIDATION_ERROR', true, { errors });
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

/**
 * Resource not found error
 */
export class NotFoundError extends AppError {
  constructor(
    resource: string,
    identifier?: string
  ) {
    const message = identifier
      ? `${resource} with identifier "${identifier}" not found`
      : `${resource} not found`;
    super(message, 404, 'NOT_FOUND', true, { resource, identifier });
    Object.setPrototypeOf(this, NotFoundError.prototype);
  }
}

/**
 * Storage operation error
 */
export class StorageError extends AppError {
  constructor(
    message: string,
    public readonly operation: 'upload' | 'download' | 'delete' | 'list',
    cause?: Error
  ) {
    super(
      message,
      500,
      'STORAGE_ERROR',
      true,
      { operation, cause: cause?.message }
    );
    Object.setPrototypeOf(this, StorageError.prototype);
  }
}

/**
 * Database operation error
 */
export class DatabaseError extends AppError {
  constructor(message: string, cause?: Error) {
    super(
      message,
      500,
      'DATABASE_ERROR',
      true,
      { cause: cause?.message }
    );
    Object.setPrototypeOf(this, DatabaseError.prototype);
  }
}

/**
 * Queue operation error
 */
export class QueueError extends AppError {
  constructor(message: string, cause?: Error) {
    super(
      message,
      500,
      'QUEUE_ERROR',
      true,
      { cause: cause?.message }
    );
    Object.setPrototypeOf(this, QueueError.prototype);
  }
}

/**
 * File processing error
 */
export class FileProcessingError extends AppError {
  constructor(
    message: string,
    public readonly filePath: string,
    cause?: Error
  ) {
    super(
      message,
      500,
      'FILE_PROCESSING_ERROR',
      true,
      { filePath, cause: cause?.message }
    );
    Object.setPrototypeOf(this, FileProcessingError.prototype);
  }
}

/**
 * Business logic error
 */
export class BusinessLogicError extends AppError {
  constructor(message: string, code: string = 'BUSINESS_ERROR') {
    super(message, 422, code, true);
    Object.setPrototypeOf(this, BusinessLogicError.prototype);
  }
}

/**
 * Unauthorized error
 */
export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED');
    Object.setPrototypeOf(this, UnauthorizedError.prototype);
  }
}

/**
 * Forbidden error
 */
export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
    Object.setPrototypeOf(this, ForbiddenError.prototype);
  }
}

/**
 * Conflict error (e.g., duplicate resource)
 */
export class ConflictError extends AppError {
  constructor(message: string, resource?: string) {
    super(message, 409, 'CONFLICT', true, { resource });
    Object.setPrototypeOf(this, ConflictError.prototype);
  }
}

/**
 * Notification error for notification channel failures
 */
export class NotificationError extends AppError {
  constructor(
    message: string,
    public readonly channelType: string,
    public readonly retryable: boolean = false,
    cause?: Error
  ) {
    super(
      message,
      500,
      'NOTIFICATION_ERROR',
      true,
      { channelType, retryable, cause: cause?.message }
    );
    Object.setPrototypeOf(this, NotificationError.prototype);
  }
}
