import { FilePath } from "../value-objects/file-path.vo";
import { Progress } from "../value-objects/progress.vo";
import { JobId } from "../value-objects/job-id.vo";
import { ExcelData, JobStatus } from "@shared/types";

export interface GenerationJobProps {
  id: JobId;
  templateId: string;
  mappingId: string;
  templatePath: FilePath;
  excelData: ExcelData;
  excelFilePath: string;
  excelFileId?: string;
  status: JobStatus;
  progress: Progress;
  totalRows: number;
  processedRows: number;
  outputFiles: string[];
  errorMessage?: string;
  createdAt: Date;
  completedAt?: Date;
}

/**
 * GenerationJob Entity
 * Represents a document generation job with business rules
 */
export class GenerationJobEntity {
  private constructor(private readonly props: GenerationJobProps) {}

  static create(params: {
    templateId: string;
    mappingId: string;
    templatePath: FilePath;
    excelData: ExcelData;
    excelFilePath: string;
    excelFileId?: string;
  }): GenerationJobEntity {
    return new GenerationJobEntity({
      id: JobId.generate(),
      templateId: params.templateId,
      mappingId: params.mappingId,
      templatePath: params.templatePath,
      excelData: params.excelData,
      excelFilePath: params.excelFilePath,
      excelFileId: params.excelFileId,
      status: "PENDING",
      progress: Progress.zero(),
      totalRows: params.excelData.rowCount,
      processedRows: 0,
      outputFiles: [],
      createdAt: new Date(),
    });
  }

  static fromPersistence(props: GenerationJobProps): GenerationJobEntity {
    return new GenerationJobEntity(props);
  }

  // Getters
  get id(): JobId {
    return this.props.id;
  }

  get templateId(): string {
    return this.props.templateId;
  }

  get mappingId(): string {
    return this.props.mappingId;
  }

  get templatePath(): FilePath {
    return this.props.templatePath;
  }

  get excelData(): ExcelData {
    return this.props.excelData;
  }

  get excelFilePath(): string {
    return this.props.excelFilePath;
  }

  get excelFileId(): string | undefined {
    return this.props.excelFileId;
  }

  get status(): JobStatus {
    return this.props.status;
  }

  get progress(): Progress {
    return this.props.progress;
  }

  get totalRows(): number {
    return this.props.totalRows;
  }

  get processedRows(): number {
    return this.props.processedRows;
  }

  get outputFiles(): string[] {
    return [...this.props.outputFiles];
  }

  get errorMessage(): string | undefined {
    return this.props.errorMessage;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get completedAt(): Date | undefined {
    return this.props.completedAt;
  }

  // Business logic methods

  /**
   * Start job processing
   * Transition from PENDING or PROCESSING to PROCESSING
   * (Allows restart from PROCESSING for retry scenarios)
   */
  start(): void {
    if (this.props.status !== "PENDING" && this.props.status !== "PROCESSING") {
      throw new Error(`Cannot start job with status ${this.props.status}`);
    }
    this.props.status = "PROCESSING";
  }

  /**
   * Update job progress
   */
  updateProgress(progress: Progress): void {
    if (!this.isProcessing()) {
      throw new Error("Can only update progress for processing jobs");
    }
    this.props.progress = progress;
  }

  /**
   * Update processed rows count
   */
  updateProcessedRows(count: number): void {
    if (count < 0 || count > this.props.totalRows) {
      throw new Error(`Invalid processed rows count: ${count}`);
    }
    this.props.processedRows = count;
  }

  /**
   * Mark job as completed
   */
  complete(outputFiles: string[]): void {
    if (!this.isProcessing()) {
      throw new Error("Can only complete processing jobs");
    }
    this.props.status = "COMPLETED";
    this.props.progress = Progress.complete();
    this.props.processedRows = this.props.totalRows;
    this.props.outputFiles = outputFiles;
    this.props.completedAt = new Date();
  }

  /**
   * Mark job as failed
   */
  fail(errorMessage: string): void {
    if (this.isCompleted()) {
      throw new Error("Cannot fail completed job");
    }
    this.props.status = "FAILED";
    this.props.errorMessage = errorMessage;
    this.props.completedAt = new Date();
  }

  /**
   * Cancel job
   */
  cancel(): void {
    if (this.isCompleted() || this.isFailed()) {
      throw new Error("Cannot cancel completed or failed job");
    }
    this.props.status = "CANCELLED";
    this.props.completedAt = new Date();
  }

  // Query methods

  isPending(): boolean {
    return this.props.status === "PENDING";
  }

  isProcessing(): boolean {
    return this.props.status === "PROCESSING";
  }

  isCompleted(): boolean {
    return this.props.status === "COMPLETED";
  }

  isFailed(): boolean {
    return this.props.status === "FAILED";
  }

  isCancelled(): boolean {
    return this.props.status === "CANCELLED";
  }

  isFinished(): boolean {
    return this.isCompleted() || this.isFailed() || this.isCancelled();
  }

  hasErrors(): boolean {
    return !!this.props.errorMessage;
  }

  /**
   * Get duration in milliseconds
   */
  getDuration(): number | null {
    if (!this.props.completedAt) {
      return null;
    }
    return this.props.completedAt.getTime() - this.props.createdAt.getTime();
  }

  /**
   * Convert to persistence format
   */
  toPersistence() {
    return {
      id: this.props.id.value,
      templateId: this.props.templateId,
      mappingId: this.props.mappingId,
      excelFilePath: this.props.excelFilePath,
      excelFileId: this.props.excelFileId,
      status: this.props.status,
      totalRows: this.props.totalRows,
      processedRows: this.props.processedRows,
      outputFiles: this.props.outputFiles,
      errorMessage: this.props.errorMessage,
      createdAt: this.props.createdAt,
      completedAt: this.props.completedAt,
    };
  }

  /**
   * Convert to API response format
   */
  toResponse() {
    return {
      id: this.props.id.value,
      templateId: this.props.templateId,
      mappingId: this.props.mappingId,
      status: this.props.status,
      progress: this.props.progress.value,
      totalRows: this.props.totalRows,
      processedRows: this.props.processedRows,
      createdAt: this.props.createdAt.toISOString(),
      completedAt: this.props.completedAt?.toISOString(),
      errorMessage: this.props.errorMessage,
    };
  }
}
