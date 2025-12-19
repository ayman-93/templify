import { Result, AsyncResult } from '../types';

/**
 * Utility functions for working with Result types
 * Provides railway-oriented programming pattern for error handling
 */

export class ResultUtils {
  /**
   * Create a successful result
   */
  static ok<T>(value: T): Result<T, never> {
    return { success: true, value };
  }

  /**
   * Create a failed result
   */
  static fail<E>(error: E): Result<never, E> {
    return { success: false, error };
  }

  /**
   * Map a successful result to a new value
   */
  static map<T, U, E>(
    result: Result<T, E>,
    fn: (value: T) => U
  ): Result<U, E> {
    if (result.success) {
      return ResultUtils.ok(fn(result.value));
    }
    return result;
  }

  /**
   * Async map
   */
  static async mapAsync<T, U, E>(
    result: Result<T, E>,
    fn: (value: T) => Promise<U>
  ): AsyncResult<U, E> {
    if (result.success) {
      const value = await fn(result.value);
      return ResultUtils.ok(value);
    }
    return result;
  }

  /**
   * FlatMap (bind) operation
   */
  static flatMap<T, U, E>(
    result: Result<T, E>,
    fn: (value: T) => Result<U, E>
  ): Result<U, E> {
    if (result.success) {
      return fn(result.value);
    }
    return result;
  }

  /**
   * Async flatMap
   */
  static async flatMapAsync<T, U, E>(
    result: Result<T, E>,
    fn: (value: T) => AsyncResult<U, E>
  ): AsyncResult<U, E> {
    if (result.success) {
      return await fn(result.value);
    }
    return result;
  }

  /**
   * Map error to a new error type
   */
  static mapError<T, E, F>(
    result: Result<T, E>,
    fn: (error: E) => F
  ): Result<T, F> {
    if (!result.success) {
      return ResultUtils.fail(fn(result.error));
    }
    return result;
  }

  /**
   * Get value or throw error
   */
  static unwrap<T, E>(result: Result<T, E>): T {
    if (result.success) {
      return result.value;
    }
    throw result.error;
  }

  /**
   * Get value or return default
   */
  static unwrapOr<T, E>(result: Result<T, E>, defaultValue: T): T {
    if (result.success) {
      return result.value;
    }
    return defaultValue;
  }

  /**
   * Convert Result to Promise (throwing on failure)
   */
  static toPromise<T, E>(result: Result<T, E>): Promise<T> {
    if (result.success) {
      return Promise.resolve(result.value);
    }
    return Promise.reject(result.error);
  }

  /**
   * Convert Promise to Result (catching errors)
   */
  static async fromPromise<T>(promise: Promise<T>): AsyncResult<T, Error> {
    try {
      const value = await promise;
      return ResultUtils.ok(value);
    } catch (error) {
      return ResultUtils.fail(error as Error);
    }
  }

  /**
   * Combine multiple results into one
   * Fails if any result fails
   */
  static combine<T, E>(results: Result<T, E>[]): Result<T[], E> {
    const values: T[] = [];

    for (const result of results) {
      if (!result.success) {
        return result;
      }
      values.push(result.value);
    }

    return ResultUtils.ok(values);
  }

  /**
   * Collect successful results, ignoring failures
   */
  static collectSuccesses<T, E>(results: Result<T, E>[]): T[] {
    return results
      .filter((r): r is { success: true; value: T } => r.success)
      .map(r => r.value);
  }

  /**
   * Collect failed results
   */
  static collectFailures<T, E>(results: Result<T, E>[]): E[] {
    return results
      .filter((r): r is { success: false; error: E } => !r.success)
      .map(r => r.error);
  }
}
