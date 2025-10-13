/**
 * FilePath Value Object
 * Encapsulates file path with validation and utility methods
 */
export class FilePath {
  private constructor(private readonly _value: string) {
    this.validate();
  }

  static create(path: string): FilePath {
    return new FilePath(path);
  }

  private validate(): void {
    if (!this._value || this._value.trim().length === 0) {
      throw new Error('File path cannot be empty');
    }
  }

  get value(): string {
    return this._value;
  }

  /**
   * Check if path is S3 URL
   */
  isS3(): boolean {
    return this._value.startsWith('s3://');
  }

  /**
   * Check if path is HTTP/HTTPS URL
   */
  isHttp(): boolean {
    return this._value.startsWith('http://') || this._value.startsWith('https://');
  }

  /**
   * Check if path is remote (S3 or HTTP)
   */
  isRemote(): boolean {
    return this.isS3() || this.isHttp();
  }

  /**
   * Check if path is local
   */
  isLocal(): boolean {
    return !this.isRemote();
  }

  /**
   * Extract filename from path
   */
  getFileName(): string {
    const parts = this._value.split('/');
    return parts[parts.length - 1] || '';
  }

  /**
   * Extract extension from path
   */
  getExtension(): string {
    const fileName = this.getFileName();
    const lastDot = fileName.lastIndexOf('.');
    return lastDot !== -1 ? fileName.substring(lastDot + 1) : '';
  }

  /**
   * Check if file has specific extension
   */
  hasExtension(ext: string): boolean {
    return this.getExtension().toLowerCase() === ext.toLowerCase();
  }

  /**
   * Equality comparison
   */
  equals(other: FilePath): boolean {
    return this._value === other._value;
  }

  toString(): string {
    return this._value;
  }

  toJSON(): string {
    return this._value;
  }
}
