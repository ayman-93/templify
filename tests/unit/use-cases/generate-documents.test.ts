import { describe, it, expect, vi, beforeEach } from "vitest";
import { GenerateDocumentsUseCase } from "@shared/core/use-cases/generate-documents/generate-documents.use-case";
import type { IStorageProvider } from "@shared/core/interfaces/storage-provider.interface";
import type { IJobQueue } from "@shared/core/interfaces/job-queue.interface";
import type { IExcelParser } from "@shared/core/interfaces/file-processor.interface";
import type {
  IJobRepository,
  ITemplateRepository,
  IMappingRepository,
} from "@shared/core/interfaces/repository.interface";
import { NotFoundError, ValidationError } from "@shared/shared/errors/app-error";

// ============================================================================
// Mock fs module for Vitest ESM compatibility
// ============================================================================
vi.mock("fs", () => ({
  existsSync: vi.fn().mockReturnValue(true),
}));

vi.mock("fs/promises", () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  unlink: vi.fn().mockResolvedValue(undefined),
}));

// Mock prisma
vi.mock("@shared/lib/prisma", () => ({
  prisma: {
    excelFile: {
      findFirst: vi.fn().mockResolvedValue({ id: "excel-file-123" }),
    },
  },
}));

// ============================================================================
// Mock Implementations
// ============================================================================

const createMockStorage = (): IStorageProvider => ({
  upload: vi.fn(),
  uploadMultiple: vi.fn(),
  download: vi.fn().mockResolvedValue({ success: true }),
  delete: vi.fn(),
  exists: vi.fn(),
  getSignedUrl: vi.fn(),
  getType: vi.fn().mockReturnValue("local"),
});

const createMockQueue = (): IJobQueue => ({
  add: vi.fn().mockResolvedValue(undefined),
  getJob: vi.fn(),
  removeJob: vi.fn(),
  getActiveJobs: vi.fn(),
});

const createMockJobRepository = (): IJobRepository => ({
  save: vi.fn().mockResolvedValue(undefined),
  findById: vi.fn(),
  findByStatus: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
});

const createMockTemplateRepository = (): ITemplateRepository => ({
  findById: vi.fn(),
  findAll: vi.fn(),
  save: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
});

const createMockMappingRepository = (): IMappingRepository => ({
  findById: vi.fn(),
  findByTemplateId: vi.fn(),
  findAll: vi.fn(),
  save: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
});

const createMockExcelParser = (): IExcelParser => ({
  parse: vi.fn().mockResolvedValue({
    success: true,
    columns: ["Name", "Email", "Date"],
    rows: [
      { Name: "John Doe", Email: "john@example.com", Date: "2024-01-01" },
      { Name: "Jane Smith", Email: "jane@example.com", Date: "2024-01-02" },
    ],
    rowCount: 2,
  }),
  getSheetNames: vi.fn(),
  getPreview: vi.fn(),
});

// Mock template data
const mockTemplate = {
  id: "template-123",
  name: "Test Template",
  filePath: "/uploads/templates/test.docx",
  placeholders: ["{{name}}", "{{email}}", "{{date}}"],
  description: "Test template",
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Mock mapping data
const mockMapping = {
  id: "mapping-456",
  name: "Test Mapping",
  templateId: "template-123",
  mappingConfig: {
    name: "Name",
    email: "Email",
    date: "Date",
  },
  createdAt: new Date(),
  updatedAt: new Date(),
};

// ============================================================================
// Test Suite
// ============================================================================

describe("GenerateDocumentsUseCase", () => {
  let useCase: GenerateDocumentsUseCase;
  let mockStorage: IStorageProvider;
  let mockQueue: IJobQueue;
  let mockJobRepository: IJobRepository;
  let mockTemplateRepository: ITemplateRepository;
  let mockMappingRepository: IMappingRepository;
  let mockExcelParser: IExcelParser;

  beforeEach(() => {
    vi.clearAllMocks();

    mockStorage = createMockStorage();
    mockQueue = createMockQueue();
    mockJobRepository = createMockJobRepository();
    mockTemplateRepository = createMockTemplateRepository();
    mockMappingRepository = createMockMappingRepository();
    mockExcelParser = createMockExcelParser();

    // Setup default mock returns
    vi.mocked(mockTemplateRepository.findById).mockResolvedValue(mockTemplate);
    vi.mocked(mockMappingRepository.findById).mockResolvedValue(mockMapping);

    useCase = new GenerateDocumentsUseCase(
      mockStorage,
      mockQueue,
      mockJobRepository,
      mockTemplateRepository,
      mockMappingRepository,
      mockExcelParser
    );
  });

  // --------------------------------------------------------------------------
  // Success Cases
  // --------------------------------------------------------------------------

  describe("Success Cases", () => {
    it("should successfully create generation job with valid inputs", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      const job = await useCase.execute(request);

      expect(job).toBeDefined();
      expect(job.id).toBeDefined();
      expect(job.templateId).toBe("template-123");
      expect(job.mappingId).toBe("mapping-456");
      expect(job.totalRows).toBe(2);
      expect(mockJobRepository.save).toHaveBeenCalledTimes(1);
    });

    it("should queue job when useQueue is true", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await useCase.execute(request);

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(mockQueue.add).toHaveBeenCalledWith(
        expect.objectContaining({
          templateId: "template-123",
          mappingId: "mapping-456",
          outputFormat: "docx",
        })
      );
    });

    it("should not queue job when useQueue is false", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: false,
      };

      await useCase.execute(request);

      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it("should use local file directly when filePath is local", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await useCase.execute(request);

      expect(mockStorage.download).not.toHaveBeenCalled();
      expect(mockExcelParser.parse).toHaveBeenCalledWith(
        "/uploads/excel/data.xlsx",
        0,
        1
      );
    });
  });

  // --------------------------------------------------------------------------
  // Error Cases
  // --------------------------------------------------------------------------

  describe("Error Cases", () => {
    it("should throw NotFoundError when template does not exist", async () => {
      vi.mocked(mockTemplateRepository.findById).mockResolvedValue(null);

      const request = {
        templateId: "nonexistent-template",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await expect(useCase.execute(request)).rejects.toThrow(NotFoundError);
      await expect(useCase.execute(request)).rejects.toThrow("Template");
    });

    it("should throw NotFoundError when mapping does not exist", async () => {
      vi.mocked(mockMappingRepository.findById).mockResolvedValue(null);

      const request = {
        templateId: "template-123",
        mappingId: "nonexistent-mapping",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await expect(useCase.execute(request)).rejects.toThrow(NotFoundError);
      await expect(useCase.execute(request)).rejects.toThrow("Mapping");
    });

    it("should throw ValidationError when mapping does not belong to template", async () => {
      vi.mocked(mockMappingRepository.findById).mockResolvedValue({
        ...mockMapping,
        templateId: "different-template-id",
      });

      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await expect(useCase.execute(request)).rejects.toThrow(ValidationError);
      await expect(useCase.execute(request)).rejects.toThrow(
        "Mapping does not belong to the specified template"
      );
    });

    it("should throw ValidationError when Excel parsing fails", async () => {
      vi.mocked(mockExcelParser.parse).mockResolvedValue({
        success: false,
        error: "Invalid Excel format",
        columns: [],
        rows: [],
        rowCount: 0,
      });

      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await expect(useCase.execute(request)).rejects.toThrow(ValidationError);
      await expect(useCase.execute(request)).rejects.toThrow(
        "Failed to parse Excel file"
      );
    });

    it("should throw ValidationError when Excel file contains no data rows", async () => {
      vi.mocked(mockExcelParser.parse).mockResolvedValue({
        success: true,
        columns: ["Name", "Email"],
        rows: [],
        rowCount: 0,
      });

      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await expect(useCase.execute(request)).rejects.toThrow(ValidationError);
      await expect(useCase.execute(request)).rejects.toThrow(
        "Excel file contains no data rows"
      );
    });
  });

  // --------------------------------------------------------------------------
  // Remote File Handling
  // --------------------------------------------------------------------------

  describe("Remote File Handling", () => {
    it("should download remote Excel file when filePath is S3 URL", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "s3://bucket/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await useCase.execute(request);

      expect(mockStorage.download).toHaveBeenCalledTimes(1);
      expect(mockStorage.download).toHaveBeenCalledWith(
        "s3://bucket/excel/data.xlsx",
        expect.stringContaining("excel_")
      );
    });

    it("should throw error when remote file download fails", async () => {
      vi.mocked(mockStorage.download).mockResolvedValue({
        success: false,
        error: "Connection timeout",
      });

      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "s3://bucket/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await expect(useCase.execute(request)).rejects.toThrow(
        "Failed to download Excel file"
      );
    });
  });

  // --------------------------------------------------------------------------
  // Job Data Tests
  // --------------------------------------------------------------------------

  describe("Job Data", () => {
    it("should include correct Excel data in job", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      const job = await useCase.execute(request);

      expect(job.totalRows).toBe(2);
    });

    it("should save job to repository", async () => {
      const request = {
        templateId: "template-123",
        mappingId: "mapping-456",
        excelFilePath: "/uploads/excel/data.xlsx",
        headerRowNumber: 1,
        outputFormat: "docx" as const,
        useQueue: true,
      };

      await useCase.execute(request);

      expect(mockJobRepository.save).toHaveBeenCalledTimes(1);
      expect(mockJobRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          templateId: "template-123",
          mappingId: "mapping-456",
        })
      );
    });
  });
});
