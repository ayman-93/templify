import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProcessDocumentGenerationUseCase } from "@shared/core/use-cases/process-generation/process-generation.use-case";
import type { IStorageProvider } from "@shared/core/interfaces/storage-provider.interface";
import type {
  IDocxProcessor,
  IPdfProcessor,
} from "@shared/core/interfaces/file-processor.interface";
import type { IJobRepository } from "@shared/core/interfaces/repository.interface";
import type { GenerationJobData } from "@shared/types";
import { GenerationJobEntity } from "@shared/core/domain/entities/generation-job.entity";
import { FileProcessingError, StorageError } from "@shared/errors/app-error";

// ============================================================================
// Mock Implementations
// ============================================================================

const createMockStorage = (): IStorageProvider => ({
  upload: vi.fn(),
  uploadMultiple: vi.fn().mockResolvedValue([
    { success: true, url: "s3://bucket/generated/job-123/doc1.pdf", key: "generated/job-123/doc1.pdf" },
    { success: true, url: "s3://bucket/generated/job-123/doc2.pdf", key: "generated/job-123/doc2.pdf" },
  ]),
  download: vi.fn().mockResolvedValue({ success: true }),
  delete: vi.fn(),
  exists: vi.fn(),
  getSignedUrl: vi.fn(),
  getType: vi.fn().mockReturnValue("local"),
});

const createMockDocxProcessor = (): IDocxProcessor => ({
  extractPlaceholders: vi.fn(),
  generateDocument: vi.fn(),
  generateDocuments: vi.fn().mockResolvedValue({
    success: true,
    generatedFiles: [
      "/uploads/generated/job-123/document_1.docx",
      "/uploads/generated/job-123/document_2.docx",
    ],
    errors: [],
  }),
});

const createMockPdfProcessor = (): IPdfProcessor => ({
  convert: vi.fn(),
  convertMultiple: vi.fn().mockResolvedValue({
    convertedFiles: [
      "/uploads/generated/job-123/document_1.pdf",
      "/uploads/generated/job-123/document_2.pdf",
    ],
    errors: [],
  }),
});

const createMockJobRepository = (): IJobRepository => ({
  save: vi.fn().mockResolvedValue(undefined),
  findById: vi.fn(),
  findByStatus: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
});

// Mock job entity (jobId must be at least 10 characters)
const createMockJobEntity = (jobId: string = "job-1234567890"): GenerationJobEntity => {
  const job = {
    id: { value: jobId },
    templateId: "template-123",
    mappingId: "mapping-456",
    status: "PENDING" as const,
    excelData: {
      columns: ["Name", "Email"],
      rows: [
        { Name: "John Doe", Email: "john@example.com" },
        { Name: "Jane Smith", Email: "jane@example.com" },
      ],
      rowCount: 2,
    },
    start: vi.fn(),
    complete: vi.fn(),
    fail: vi.fn(),
    toJSON: vi.fn(),
  };
  return job as unknown as GenerationJobEntity;
};

// Mock job data (jobId must be at least 10 characters)
const createMockJobData = (jobId: string = "job-1234567890"): GenerationJobData => ({
  jobId,
  templateId: "template-123",
  mappingId: "mapping-456",
  templatePath: "/uploads/templates/test.docx",
  mappingConfig: {
    name: "Name",
    email: "Email",
  },
  excelData: {
    columns: ["Name", "Email"],
    rows: [
      { Name: "John Doe", Email: "john@example.com" },
      { Name: "Jane Smith", Email: "jane@example.com" },
    ],
    rowCount: 2,
  },
  outputFormat: "pdf",
});

// ============================================================================
// Test Suite
// ============================================================================

describe("ProcessDocumentGenerationUseCase", () => {
  let useCase: ProcessDocumentGenerationUseCase;
  let mockStorage: IStorageProvider;
  let mockDocxProcessor: IDocxProcessor;
  let mockPdfProcessor: IPdfProcessor;
  let mockJobRepository: IJobRepository;

  beforeEach(() => {
    vi.clearAllMocks();

    mockStorage = createMockStorage();
    mockDocxProcessor = createMockDocxProcessor();
    mockPdfProcessor = createMockPdfProcessor();
    mockJobRepository = createMockJobRepository();

    // Setup default job repository mock
    const mockJob = createMockJobEntity();
    vi.mocked(mockJobRepository.findById).mockResolvedValue(mockJob);

    useCase = new ProcessDocumentGenerationUseCase(
      mockStorage,
      mockDocxProcessor,
      mockPdfProcessor,
      mockJobRepository,
      "/uploads"
    );
  });

  // --------------------------------------------------------------------------
  // Success Cases
  // --------------------------------------------------------------------------

  describe("Success Cases", () => {
    it("should successfully process job and generate documents", async () => {
      const jobData = createMockJobData();

      await expect(useCase.execute(jobData)).resolves.not.toThrow();

      expect(mockDocxProcessor.generateDocuments).toHaveBeenCalled();
      expect(mockPdfProcessor.convertMultiple).toHaveBeenCalled();
    });

    it("should call progress callback during generation", async () => {
      const jobData = createMockJobData();
      const progressCallback = vi.fn().mockResolvedValue(undefined);

      await useCase.execute(jobData, { onProgress: progressCallback });

      // Progress should be called multiple times (5%, during docx, during pdf, 90%, 100%)
      expect(progressCallback).toHaveBeenCalled();
      expect(progressCallback).toHaveBeenCalledWith(5);
      expect(progressCallback).toHaveBeenCalledWith(100);
    });

    it("should upload generated files to storage", async () => {
      const jobData = createMockJobData();

      await useCase.execute(jobData);

      expect(mockStorage.uploadMultiple).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            storageKey: expect.stringContaining("generated/job-1234567890"),
            contentType: "application/pdf",
          }),
        ])
      );
    });
  });

  // --------------------------------------------------------------------------
  // Job Status Updates
  // --------------------------------------------------------------------------

  describe("Job Status Updates", () => {
    it("should update job status to PROCESSING at start", async () => {
      const mockJob = createMockJobEntity();
      vi.mocked(mockJobRepository.findById).mockResolvedValue(mockJob);

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      expect(mockJob.start).toHaveBeenCalled();
      expect(mockJobRepository.save).toHaveBeenCalled();
    });

    it("should update job status to COMPLETED on success", async () => {
      const mockJob = createMockJobEntity();
      vi.mocked(mockJobRepository.findById).mockResolvedValue(mockJob);

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      expect(mockJob.complete).toHaveBeenCalled();
      expect(mockJobRepository.save).toHaveBeenCalledTimes(2); // Once for start, once for complete
    });

    it("should throw error on processing failure (failure marking handled by queue)", async () => {
      const mockJob = createMockJobEntity();
      vi.mocked(mockJobRepository.findById).mockResolvedValue(mockJob);

      // Make docx generation fail
      vi.mocked(mockDocxProcessor.generateDocuments).mockResolvedValue({
        success: false,
        generatedFiles: [],
        errors: [{ row: 1, error: "Template error" }],
      });

      const jobData = createMockJobData();

      await expect(useCase.execute(jobData)).rejects.toThrow(FileProcessingError);

      // Note: job.fail() is NOT called here - the queue/worker handles
      // marking jobs as failed after all retries are exhausted
      expect(mockJob.fail).not.toHaveBeenCalled();
    });
  });

  // --------------------------------------------------------------------------
  // Template Handling
  // --------------------------------------------------------------------------

  describe("Template Handling", () => {
    it("should use local template directly when path is local", async () => {
      const jobData = createMockJobData();
      jobData.templatePath = "/uploads/templates/local.docx";

      await useCase.execute(jobData);

      // Should not download for local files
      expect(mockStorage.download).not.toHaveBeenCalled();
    });

    it("should download remote template when needed", async () => {
      const jobData = createMockJobData();
      jobData.templatePath = "s3://bucket/templates/remote.docx";

      await useCase.execute(jobData);

      expect(mockStorage.download).toHaveBeenCalledWith(
        "s3://bucket/templates/remote.docx",
        expect.stringContaining("template.docx")
      );
    });

    it("should throw StorageError when template download fails", async () => {
      vi.mocked(mockStorage.download).mockResolvedValue({
        success: false,
        error: "Access denied",
      });

      const jobData = createMockJobData();
      jobData.templatePath = "s3://bucket/templates/remote.docx";

      await expect(useCase.execute(jobData)).rejects.toThrow(StorageError);
    });
  });

  // --------------------------------------------------------------------------
  // PDF Conversion
  // --------------------------------------------------------------------------

  describe("PDF Conversion", () => {
    it("should convert DOCX to PDF correctly", async () => {
      const jobData = createMockJobData();

      await useCase.execute(jobData);

      expect(mockPdfProcessor.convertMultiple).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.stringContaining("document_1.docx"),
          expect.stringContaining("document_2.docx"),
        ]),
        true, // Delete originals
        expect.any(Function)
      );
    });

    it("should handle PDF conversion errors gracefully", async () => {
      vi.mocked(mockPdfProcessor.convertMultiple).mockResolvedValue({
        convertedFiles: ["/uploads/generated/job-123/document_1.pdf"],
        errors: [{ file: "document_2.docx", error: "Conversion failed" }],
      });

      const mockJob = createMockJobEntity();
      vi.mocked(mockJobRepository.findById).mockResolvedValue(mockJob);

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      // Job should still complete but with partial success
      expect(mockJob.complete).toHaveBeenCalled();
    });
  });

  // --------------------------------------------------------------------------
  // Error Handling
  // --------------------------------------------------------------------------

  describe("Error Handling", () => {
    it("should throw error when job not found", async () => {
      vi.mocked(mockJobRepository.findById).mockResolvedValue(null);

      const jobData = createMockJobData();

      await expect(useCase.execute(jobData)).rejects.toThrow("Job job-1234567890 not found");
    });

    it("should throw FileProcessingError when document generation fails", async () => {
      vi.mocked(mockDocxProcessor.generateDocuments).mockResolvedValue({
        success: false,
        generatedFiles: [],
        errors: [],
      });

      const jobData = createMockJobData();

      await expect(useCase.execute(jobData)).rejects.toThrow(FileProcessingError);
    });

    it("should re-throw errors for queue to handle retries", async () => {
      const mockJob = createMockJobEntity();
      vi.mocked(mockJobRepository.findById).mockResolvedValue(mockJob);

      vi.mocked(mockDocxProcessor.generateDocuments).mockRejectedValue(
        new Error("Unexpected error")
      );

      const jobData = createMockJobData();

      await expect(useCase.execute(jobData)).rejects.toThrow("Unexpected error");
      // Note: job.fail() is NOT called here - the queue/worker handles
      // marking jobs as failed after all retries are exhausted
      expect(mockJob.fail).not.toHaveBeenCalled();
    });
  });

  // --------------------------------------------------------------------------
  // Storage Operations
  // --------------------------------------------------------------------------

  describe("Storage Operations", () => {
    it("should cleanup local files after S3 upload", async () => {
      vi.mocked(mockStorage.getType).mockReturnValue("s3");

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      // Should have called fs operations for cleanup
      const { unlink, rm } = await import("fs/promises");
      expect(unlink).toHaveBeenCalled();
      expect(rm).toHaveBeenCalled();
    });

    it("should not cleanup local files when using local storage", async () => {
      vi.mocked(mockStorage.getType).mockReturnValue("local");
      vi.mocked(mockStorage.uploadMultiple).mockResolvedValue([]);

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      // Files should not be deleted for local storage
      const { rm } = await import("fs/promises");
      expect(rm).not.toHaveBeenCalled();
    });
  });

  // --------------------------------------------------------------------------
  // Document Records
  // --------------------------------------------------------------------------

  describe("Document Records", () => {
    it("should create document records in database", async () => {
      const { prisma } = await import("@shared/lib/prisma");

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      expect(prisma.generatedDocument.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            jobId: "job-1234567890",
            rowIndex: 1,
            fileName: expect.stringContaining("document_1.pdf"),
          }),
          expect.objectContaining({
            jobId: "job-1234567890",
            rowIndex: 2,
            fileName: expect.stringContaining("document_2.pdf"),
          }),
        ]),
      });
    });

    it("should include file sizes in document records", async () => {
      const { prisma } = await import("@shared/lib/prisma");

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      expect(prisma.generatedDocument.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            fileSize: expect.any(Number),
          }),
        ]),
      });
    });

    it("should include row data in document records", async () => {
      const { prisma } = await import("@shared/lib/prisma");

      const jobData = createMockJobData();
      await useCase.execute(jobData);

      // rowData is serialized to JSON string for SQLite storage
      expect(prisma.generatedDocument.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            rowData: expect.stringContaining("John Doe"),
          }),
        ]),
      });
    });
  });
});
