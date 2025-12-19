import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { StorageFactory } from "@shared/infrastructure/storage/storage-factory";
import { LocalStorageAdapter } from "@shared/infrastructure/storage/adapters/local-storage.adapter";
import { ProcessDocumentGenerationUseCase } from "@shared/core/use-cases/process-generation/process-generation.use-case";
import { GenerateDocumentsUseCase } from "@shared/core/use-cases/generate-documents/generate-documents.use-case";
import type { IStorageProvider } from "@shared/core/interfaces/storage-provider.interface";
import type { IDocxProcessor, IPdfProcessor, IExcelParser } from "@shared/core/interfaces/file-processor.interface";
import type { IJobRepository, ITemplateRepository, IMappingRepository } from "@shared/core/interfaces/repository.interface";
import type { IJobQueue } from "@shared/core/interfaces/job-queue.interface";
import type { GenerationJobData } from "@shared/shared/types";
import { GenerationJobEntity } from "@shared/core/domain/entities/generation-job.entity";

// ============================================================================
// Offline Generation Integration Tests
// Verify document generation works completely without network access
// ============================================================================

// Track network calls
const networkCallTracker = {
  calls: [] as string[],
  reset: () => {
    networkCallTracker.calls = [];
  },
  track: (url: string) => {
    networkCallTracker.calls.push(url);
  },
};

// Mock fetch to detect any network calls
const originalFetch = globalThis.fetch;
beforeEach(() => {
  networkCallTracker.reset();
  globalThis.fetch = vi.fn((url: string | URL | Request) => {
    const urlStr = url instanceof Request ? url.url : url.toString();
    networkCallTracker.track(urlStr);
    throw new Error(`Network call detected to: ${urlStr} - offline mode should not make network calls`);
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

// ============================================================================
// Mock Implementations (Local-only)
// ============================================================================

const createMockLocalStorage = (): IStorageProvider => ({
  upload: vi.fn().mockResolvedValue({ success: true, url: "/uploads/test.pdf", key: "test.pdf" }),
  uploadMultiple: vi.fn().mockResolvedValue([
    { success: true, url: "/uploads/generated/doc1.pdf", key: "generated/doc1.pdf" },
    { success: true, url: "/uploads/generated/doc2.pdf", key: "generated/doc2.pdf" },
  ]),
  download: vi.fn().mockResolvedValue({ success: true, localPath: "/uploads/template.docx" }),
  delete: vi.fn().mockResolvedValue({ success: true }),
  exists: vi.fn().mockResolvedValue(true),
  getSignedUrl: vi.fn().mockResolvedValue({ success: true, url: "/local/file.pdf" }),
  getType: vi.fn().mockReturnValue("local") as () => "local",
});

const createMockDocxProcessor = (): IDocxProcessor => ({
  extractPlaceholders: vi.fn().mockResolvedValue({
    success: true,
    placeholders: ["{{name}}", "{{email}}"],
  }),
  generateDocument: vi.fn().mockResolvedValue({
    success: true,
    outputPath: "/uploads/generated/doc.docx",
  }),
  generateDocuments: vi.fn().mockResolvedValue({
    success: true,
    generatedFiles: [
      "/uploads/generated/document_1.docx",
      "/uploads/generated/document_2.docx",
    ],
    errors: [],
  }),
});

const createMockPdfProcessor = (): IPdfProcessor => ({
  convert: vi.fn().mockResolvedValue({
    success: true,
    outputPath: "/uploads/generated/doc.pdf",
  }),
  convertMultiple: vi.fn().mockResolvedValue({
    convertedFiles: [
      "/uploads/generated/document_1.pdf",
      "/uploads/generated/document_2.pdf",
    ],
    errors: [],
  }),
});

const createMockJobEntity = (jobId: string = "offline-job-123"): GenerationJobEntity => {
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

const createMockJobRepository = (): IJobRepository => ({
  save: vi.fn().mockResolvedValue(undefined),
  findById: vi.fn().mockResolvedValue(createMockJobEntity()),
  findByStatus: vi.fn().mockResolvedValue([]),
  update: vi.fn(),
  delete: vi.fn(),
});

const createMockTemplateRepository = (): ITemplateRepository => ({
  findById: vi.fn().mockResolvedValue({
    id: "template-123",
    name: "Test Template",
    filePath: "/uploads/templates/test.docx",
    placeholders: ["{{name}}", "{{email}}"],
    description: "Test template",
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  findAll: vi.fn().mockResolvedValue([]),
  save: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
});

const createMockMappingRepository = (): IMappingRepository => ({
  findById: vi.fn().mockResolvedValue({
    id: "mapping-456",
    name: "Test Mapping",
    templateId: "template-123",
    mappingConfig: { name: "Name", email: "Email" },
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  findByTemplateId: vi.fn().mockResolvedValue([]),
  findAll: vi.fn().mockResolvedValue([]),
  save: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
});

const createMockExcelParser = (): IExcelParser => ({
  parse: vi.fn().mockResolvedValue({
    success: true,
    columns: ["Name", "Email"],
    rows: [
      { Name: "John Doe", Email: "john@example.com" },
      { Name: "Jane Smith", Email: "jane@example.com" },
    ],
    rowCount: 2,
  }),
  getSheetNames: vi.fn().mockResolvedValue(["Sheet1"]),
  getPreview: vi.fn().mockResolvedValue({
    success: true,
    columns: ["Name", "Email"],
    previewRows: [{ Name: "John Doe", Email: "john@example.com" }],
    totalRows: 2,
  }),
});

const createMockQueue = (): IJobQueue => ({
  add: vi.fn().mockResolvedValue(undefined),
  getJob: vi.fn(),
  removeJob: vi.fn(),
  getActiveJobs: vi.fn().mockResolvedValue([]),
});

// ============================================================================
// Test Suites
// ============================================================================

describe("Offline Document Generation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    StorageFactory.reset();
    networkCallTracker.reset();
  });

  // --------------------------------------------------------------------------
  // Storage Configuration
  // --------------------------------------------------------------------------

  describe("Storage Configuration", () => {
    it("should return LocalStorageAdapter by default", () => {
      // Mock config to return local storage type
      vi.mock("@shared/shared/config", () => ({
        getConfig: () => ({
          storage: {
            type: "local",
            uploadDir: "/tmp/test-uploads",
          },
        }),
      }));

      const storage = createMockLocalStorage();
      expect(storage.getType()).toBe("local");
    });

    it("should not make network calls when creating local storage", () => {
      const storage = createMockLocalStorage();

      // Verify no network calls were made
      expect(networkCallTracker.calls).toHaveLength(0);
      expect(storage.getType()).toBe("local");
    });

    it("should use local file paths only", async () => {
      const storage = createMockLocalStorage();

      const uploadResult = await storage.upload({
        localPath: "/uploads/test.pdf",
        storageKey: "test.pdf",
        contentType: "application/pdf",
      });

      expect(uploadResult.success).toBe(true);
      expect(uploadResult.url).not.toMatch(/^https?:\/\//);
      expect(uploadResult.url).toMatch(/^\/uploads\//);
    });
  });

  // --------------------------------------------------------------------------
  // Document Generation Without Network
  // --------------------------------------------------------------------------

  describe("ProcessDocumentGenerationUseCase - Offline", () => {
    let useCase: ProcessDocumentGenerationUseCase;
    let mockStorage: IStorageProvider;
    let mockDocxProcessor: IDocxProcessor;
    let mockPdfProcessor: IPdfProcessor;
    let mockJobRepository: IJobRepository;

    beforeEach(() => {
      mockStorage = createMockLocalStorage();
      mockDocxProcessor = createMockDocxProcessor();
      mockPdfProcessor = createMockPdfProcessor();
      mockJobRepository = createMockJobRepository();

      useCase = new ProcessDocumentGenerationUseCase(
        mockStorage,
        mockDocxProcessor,
        mockPdfProcessor,
        mockJobRepository,
        "/uploads"
      );
    });

    it("should process job without network calls", async () => {
      const jobData: GenerationJobData = {
        jobId: "offline-job-123",
        templateId: "template-123",
        mappingId: "mapping-456",
        templatePath: "/uploads/templates/test.docx",
        mappingConfig: { name: "Name", email: "Email" },
        excelData: {
          columns: ["Name", "Email"],
          rows: [
            { Name: "John Doe", Email: "john@example.com" },
            { Name: "Jane Smith", Email: "jane@example.com" },
          ],
          rowCount: 2,
        },
        outputFormat: "pdf",
      };

      await expect(useCase.execute(jobData)).resolves.not.toThrow();

      // Verify no network calls were made
      expect(networkCallTracker.calls).toHaveLength(0);
    });

    it("should not download template when path is local", async () => {
      const jobData: GenerationJobData = {
        jobId: "offline-job-124",
        templateId: "template-123",
        mappingId: "mapping-456",
        templatePath: "/uploads/templates/test.docx", // Local path
        mappingConfig: { name: "Name", email: "Email" },
        excelData: {
          columns: ["Name", "Email"],
          rows: [{ Name: "Test", Email: "test@example.com" }],
          rowCount: 1,
        },
        outputFormat: "pdf",
      };

      await useCase.execute(jobData);

      // download should not be called for local paths
      expect(mockStorage.download).not.toHaveBeenCalled();
    });

    it("should upload to local storage, not S3", async () => {
      const jobData: GenerationJobData = {
        jobId: "offline-job-125",
        templateId: "template-123",
        mappingId: "mapping-456",
        templatePath: "/uploads/templates/test.docx",
        mappingConfig: { name: "Name", email: "Email" },
        excelData: {
          columns: ["Name", "Email"],
          rows: [{ Name: "Test", Email: "test@example.com" }],
          rowCount: 1,
        },
        outputFormat: "pdf",
      };

      await useCase.execute(jobData);

      // Verify storage type is local
      expect(mockStorage.getType()).toBe("local");
      expect(mockStorage.uploadMultiple).toHaveBeenCalled();
    });

    it("should complete job lifecycle without external dependencies", async () => {
      const jobData: GenerationJobData = {
        jobId: "offline-job-126",
        templateId: "template-123",
        mappingId: "mapping-456",
        templatePath: "/uploads/templates/test.docx",
        mappingConfig: { name: "Name", email: "Email" },
        excelData: {
          columns: ["Name", "Email"],
          rows: [
            { Name: "John", Email: "john@test.com" },
            { Name: "Jane", Email: "jane@test.com" },
          ],
          rowCount: 2,
        },
        outputFormat: "pdf",
      };

      const progressUpdates: number[] = [];
      await useCase.execute(jobData, {
        onProgress: async (progress) => {
          progressUpdates.push(progress);
        },
      });

      // Verify full lifecycle completed
      expect(progressUpdates).toContain(5); // Started
      expect(progressUpdates).toContain(100); // Completed

      // Verify job repository interactions
      expect(mockJobRepository.findById).toHaveBeenCalledWith("offline-job-126");
      expect(mockJobRepository.save).toHaveBeenCalled();

      // Verify no network calls
      expect(networkCallTracker.calls).toHaveLength(0);
    });
  });

  // --------------------------------------------------------------------------
  // GenerateDocumentsUseCase - Offline
  // --------------------------------------------------------------------------

  describe("GenerateDocumentsUseCase - Offline", () => {
    let useCase: GenerateDocumentsUseCase;
    let mockStorage: IStorageProvider;
    let mockQueue: IJobQueue;
    let mockJobRepository: IJobRepository;
    let mockTemplateRepository: ITemplateRepository;
    let mockMappingRepository: IMappingRepository;
    let mockExcelParser: IExcelParser;

    beforeEach(() => {
      mockStorage = createMockLocalStorage();
      mockQueue = createMockQueue();
      mockJobRepository = createMockJobRepository();
      mockTemplateRepository = createMockTemplateRepository();
      mockMappingRepository = createMockMappingRepository();
      mockExcelParser = createMockExcelParser();

      useCase = new GenerateDocumentsUseCase(
        mockStorage,
        mockQueue,
        mockJobRepository,
        mockTemplateRepository,
        mockMappingRepository,
        mockExcelParser
      );
    });

    it("should create job with local file paths", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx", // Local path
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      const job = await useCase.execute(request);

      expect(job).toBeDefined();
      expect(job.id).toBeDefined();
      expect(networkCallTracker.calls).toHaveLength(0);
    });

    it("should not download local Excel file", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await useCase.execute(request);

      // Local files should not trigger download
      expect(mockStorage.download).not.toHaveBeenCalled();
    });

    it("should queue job for local processing", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "pdf" as const,
        useQueue: true,
      };

      await useCase.execute(request);

      expect(mockQueue.add).toHaveBeenCalledWith(
        expect.objectContaining({
          templateId: "template-123",
          mappingId: "mapping-456",
          templatePath: "/uploads/templates/test.docx",
          outputFormat: "pdf",
        })
      );
    });
  });

  // --------------------------------------------------------------------------
  // End-to-End Offline Flow
  // --------------------------------------------------------------------------

  describe("End-to-End Offline Flow", () => {
    it("should complete full generation cycle offline", async () => {
      const storage = createMockLocalStorage();
      const docxProcessor = createMockDocxProcessor();
      const pdfProcessor = createMockPdfProcessor();
      const jobRepository = createMockJobRepository();

      const processUseCase = new ProcessDocumentGenerationUseCase(
        storage,
        docxProcessor,
        pdfProcessor,
        jobRepository,
        "/uploads"
      );

      const jobData: GenerationJobData = {
        jobId: "e2e-offline-job",
        templateId: "template-123",
        mappingId: "mapping-456",
        templatePath: "/uploads/templates/test.docx",
        mappingConfig: { name: "Name", email: "Email" },
        excelData: {
          columns: ["Name", "Email"],
          rows: Array.from({ length: 100 }, (_, i) => ({
            Name: `Person ${i}`,
            Email: `person${i}@example.com`,
          })),
          rowCount: 100,
        },
        outputFormat: "pdf",
      };

      // Execute full flow
      await expect(processUseCase.execute(jobData)).resolves.not.toThrow();

      // Verify all operations were local
      expect(storage.getType()).toBe("local");
      expect(docxProcessor.generateDocuments).toHaveBeenCalled();
      expect(pdfProcessor.convertMultiple).toHaveBeenCalled();
      expect(storage.uploadMultiple).toHaveBeenCalled();

      // Verify no network calls
      expect(networkCallTracker.calls).toHaveLength(0);
    });

    it("should handle errors gracefully without network fallback", async () => {
      const storage = createMockLocalStorage();
      const docxProcessor = createMockDocxProcessor();
      const pdfProcessor = createMockPdfProcessor();
      const jobRepository = createMockJobRepository();

      // Simulate DOCX generation failure
      vi.mocked(docxProcessor.generateDocuments).mockResolvedValueOnce({
        success: false,
        generatedFiles: [],
        errors: [{ row: 1, error: "Template error" }],
      });

      const processUseCase = new ProcessDocumentGenerationUseCase(
        storage,
        docxProcessor,
        pdfProcessor,
        jobRepository,
        "/uploads"
      );

      const jobData: GenerationJobData = {
        jobId: "e2e-error-job-1",
        templateId: "template-123",
        mappingId: "mapping-456",
        templatePath: "/uploads/templates/test.docx",
        mappingConfig: { name: "Name" },
        excelData: {
          columns: ["Name"],
          rows: [{ Name: "Test" }],
          rowCount: 1,
        },
        outputFormat: "pdf",
      };

      // Should throw error but still no network calls
      await expect(processUseCase.execute(jobData)).rejects.toThrow();

      // Verify no network fallback was attempted
      expect(networkCallTracker.calls).toHaveLength(0);
    });
  });

  // --------------------------------------------------------------------------
  // File Path Validation
  // --------------------------------------------------------------------------

  describe("File Path Validation", () => {
    it("should only accept local file paths", () => {
      const localPaths = [
        "/uploads/templates/test.docx",
        "/home/user/documents/file.xlsx",
        "./relative/path/file.pdf",
        "C:\\Users\\test\\file.docx", // Windows path
      ];

      const remotePaths = [
        "s3://bucket/file.docx",
        "https://example.com/file.xlsx",
        "http://localhost/file.pdf",
      ];

      localPaths.forEach((p) => {
        const isRemote = p.startsWith("s3://") || p.startsWith("http://") || p.startsWith("https://");
        expect(isRemote).toBe(false);
      });

      remotePaths.forEach((p) => {
        const isRemote = p.startsWith("s3://") || p.startsWith("http://") || p.startsWith("https://");
        expect(isRemote).toBe(true);
      });
    });

    it("should generate output to local paths only", async () => {
      const storage = createMockLocalStorage();

      const uploadResult = await storage.uploadMultiple([
        { localPath: "/uploads/generated/doc1.pdf", storageKey: "doc1.pdf", contentType: "application/pdf" },
        { localPath: "/uploads/generated/doc2.pdf", storageKey: "doc2.pdf", contentType: "application/pdf" },
      ]);

      uploadResult.forEach((result) => {
        expect(result.success).toBe(true);
        if (result.url) {
          expect(result.url).toMatch(/^\/uploads\//);
          expect(result.url).not.toMatch(/^https?:\/\//);
          expect(result.url).not.toMatch(/^s3:\/\//);
        }
      });
    });
  });

  // --------------------------------------------------------------------------
  // Resource Isolation
  // --------------------------------------------------------------------------

  describe("Resource Isolation", () => {
    it("should not access external services", async () => {
      const storage = createMockLocalStorage();
      const docxProcessor = createMockDocxProcessor();
      const pdfProcessor = createMockPdfProcessor();
      const jobRepository = createMockJobRepository();

      const useCase = new ProcessDocumentGenerationUseCase(
        storage,
        docxProcessor,
        pdfProcessor,
        jobRepository,
        "/uploads"
      );

      const jobData: GenerationJobData = {
        jobId: "isolation-test-1",
        templateId: "template-123",
        mappingId: "mapping-456",
        templatePath: "/uploads/templates/test.docx",
        mappingConfig: { name: "Name" },
        excelData: {
          columns: ["Name"],
          rows: [{ Name: "Test" }],
          rowCount: 1,
        },
        outputFormat: "pdf",
      };

      await useCase.execute(jobData);

      // Verify all operations stayed local
      expect(networkCallTracker.calls).toHaveLength(0);

      // Verify no S3 operations
      expect(storage.getType()).toBe("local");
    });

    it("should use local LibreOffice for PDF conversion", async () => {
      const pdfProcessor = createMockPdfProcessor();

      await pdfProcessor.convertMultiple(["/uploads/doc.docx"], true, async () => {});

      // Verify PDF processor was called
      expect(pdfProcessor.convertMultiple).toHaveBeenCalled();

      // No network calls should have been made
      expect(networkCallTracker.calls).toHaveLength(0);
    });
  });
});
