/**
 * JobId Value Object
 * Encapsulates job identifier with validation
 */
export class JobId {
  private constructor(private readonly _value: string) {
    this.validate();
  }

  static create(id: string): JobId {
    return new JobId(id);
  }

  /**
   * Generate a new unique job ID (using cuid format)
   */
  static generate(): JobId {
    // For now, use timestamp-based ID
    // In production, you might want to use a proper cuid library
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 9);
    return new JobId(`${timestamp}${random}`);
  }

  private validate(): void {
    if (!this._value || this._value.trim().length === 0) {
      throw new Error('Job ID cannot be empty');
    }

    // Basic validation for CUID format (alphanumeric, starts with 'c')
    // Adjust based on your actual ID format
    if (this._value.length < 10) {
      throw new Error('Job ID must be at least 10 characters');
    }
  }

  get value(): string {
    return this._value;
  }

  equals(other: JobId): boolean {
    return this._value === other._value;
  }

  toString(): string {
    return this._value;
  }

  toJSON(): string {
    return this._value;
  }
}
