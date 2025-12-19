/**
 * SQLite JSON Serialization Helpers
 * For converting arrays and objects to/from JSON strings in SQLite
 *
 * SQLite doesn't support native array types like PostgreSQL.
 * These utilities handle the serialization/deserialization of array
 * and object fields stored as JSON strings.
 */

/**
 * Serialize an array to JSON string for SQLite storage
 * @param arr - Array of strings to serialize
 * @returns JSON string representation
 */
export function serializeArray(arr: string[] | null | undefined): string {
  return JSON.stringify(arr ?? []);
}

/**
 * Parse a JSON string back to string array
 * @param json - JSON string from database
 * @returns Parsed array or empty array if parsing fails
 */
export function parseArray(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Serialize any object to JSON string
 * @param obj - Object to serialize
 * @returns JSON string representation
 */
export function serializeJson<T>(obj: T | null | undefined): string {
  return JSON.stringify(obj ?? {});
}

/**
 * Parse JSON string with type safety and default value
 * @param json - JSON string from database
 * @param defaultValue - Default value if parsing fails
 * @returns Parsed value or default
 */
export function parseJson<T>(json: string | null | undefined, defaultValue: T): T {
  if (!json) return defaultValue;
  try {
    return JSON.parse(json) as T;
  } catch {
    return defaultValue;
  }
}

/**
 * Type guard to check if a value is a valid array
 * Useful when dealing with Prisma Json fields that could be string or array
 */
export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

/**
 * Safely get array from a value that could be string (JSON) or already an array
 * Handles the case where Prisma might return either type
 */
export function ensureArray(value: unknown): string[] {
  if (isStringArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    return parseArray(value);
  }
  return [];
}
