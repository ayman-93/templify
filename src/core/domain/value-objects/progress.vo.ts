/**
 * Progress Value Object
 * Encapsulates progress percentage with validation
 */
export class Progress {
  private constructor(private readonly _value: number) {
    this.validate();
  }

  static create(value: number): Progress {
    return new Progress(value);
  }

  static zero(): Progress {
    return new Progress(0);
  }

  static complete(): Progress {
    return new Progress(100);
  }

  /**
   * Create progress from current/total values
   */
  static fromRatio(current: number, total: number): Progress {
    if (total === 0) {
      return Progress.zero();
    }
    const percentage = Math.round((current / total) * 100);
    return new Progress(Math.min(100, Math.max(0, percentage)));
  }

  /**
   * Create progress within a range
   * Useful for mapping sub-tasks to overall progress
   * Example: Convert task progress (0-100%) to range 50-70%
   */
  static fromRange(value: number, min: number, max: number): Progress {
    const rangeProgress = min + ((max - min) * value) / 100;
    return new Progress(Math.round(rangeProgress));
  }

  private validate(): void {
    if (this._value < 0 || this._value > 100) {
      throw new Error(`Progress must be between 0 and 100, got ${this._value}`);
    }
    if (!Number.isInteger(this._value)) {
      throw new Error(`Progress must be an integer, got ${this._value}`);
    }
  }

  get value(): number {
    return this._value;
  }

  /**
   * Check if progress is complete
   */
  isComplete(): boolean {
    return this._value === 100;
  }

  /**
   * Check if progress has started
   */
  hasStarted(): boolean {
    return this._value > 0;
  }

  /**
   * Check if progress is in progress (0 < progress < 100)
   */
  isInProgress(): boolean {
    return this._value > 0 && this._value < 100;
  }

  /**
   * Add progress (capped at 100)
   */
  add(amount: number): Progress {
    return new Progress(Math.min(100, this._value + amount));
  }

  /**
   * Compare with another progress
   */
  isGreaterThan(other: Progress): boolean {
    return this._value > other._value;
  }

  isLessThan(other: Progress): boolean {
    return this._value < other._value;
  }

  equals(other: Progress): boolean {
    return this._value === other._value;
  }

  toString(): string {
    return `${this._value}%`;
  }

  toJSON(): number {
    return this._value;
  }
}
