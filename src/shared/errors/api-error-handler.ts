import { NextResponse } from 'next/server';
import { AppError } from './app-error';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

/**
 * Global error handler for API routes
 * Converts various error types to consistent JSON responses
 */
export function handleApiError(error: unknown): NextResponse {
  console.error('[API Error]', error);

  // Handle custom AppError
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        details: error.details,
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
      },
      { status: error.statusCode }
    );
  }

  // Handle Zod validation errors
  if (error instanceof ZodError) {
    const errors = error.issues.reduce((acc: Record<string, string[]>, err) => {
      const path = err.path.join('.');
      if (!acc[path]) acc[path] = [];
      acc[path].push(err.message);
      return acc;
    }, {} as Record<string, string[]>);

    return NextResponse.json(
      {
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { errors },
      },
      { status: 400 }
    );
  }

  // Handle Prisma errors
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return NextResponse.json(
          {
            error: 'A record with this value already exists',
            code: 'DUPLICATE_RECORD',
            details: { field: error.meta?.target },
          },
          { status: 409 }
        );
      case 'P2025':
        return NextResponse.json(
          {
            error: 'Record not found',
            code: 'NOT_FOUND',
          },
          { status: 404 }
        );
      default:
        return NextResponse.json(
          {
            error: 'Database operation failed',
            code: 'DATABASE_ERROR',
            ...(process.env.NODE_ENV === 'development' && {
              details: { prismaCode: error.code }
            }),
          },
          { status: 500 }
        );
    }
  }

  // Handle generic errors
  if (error instanceof Error) {
    return NextResponse.json(
      {
        error: error.message,
        code: 'INTERNAL_ERROR',
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
      },
      { status: 500 }
    );
  }

  // Unknown error
  return NextResponse.json(
    {
      error: 'An unexpected error occurred',
      code: 'UNKNOWN_ERROR',
    },
    { status: 500 }
  );
}

/**
 * Error response builder for consistent error formatting
 */
export class ErrorResponse {
  // Error details can contain various diagnostic information of different types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static badRequest(message: string, details?: Record<string, any>) {
    return NextResponse.json(
      { error: message, code: 'BAD_REQUEST', details },
      { status: 400 }
    );
  }

  static unauthorized(message: string = 'Unauthorized') {
    return NextResponse.json(
      { error: message, code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  static forbidden(message: string = 'Forbidden') {
    return NextResponse.json(
      { error: message, code: 'FORBIDDEN' },
      { status: 403 }
    );
  }

  static notFound(resource: string) {
    return NextResponse.json(
      { error: `${resource} not found`, code: 'NOT_FOUND' },
      { status: 404 }
    );
  }

  static conflict(message: string) {
    return NextResponse.json(
      { error: message, code: 'CONFLICT' },
      { status: 409 }
    );
  }

  static internalError(message: string = 'Internal server error') {
    return NextResponse.json(
      { error: message, code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
}
