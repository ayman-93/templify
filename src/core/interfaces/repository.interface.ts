import { GenerationJobEntity } from '../domain/entities/generation-job.entity';

/**
 * Base Repository Interface
 * Defines common repository operations
 */
export interface IRepository<T, ID> {
  findById(id: ID): Promise<T | null>;
  save(entity: T): Promise<void>;
  delete(id: ID): Promise<void>;
}

/**
 * Job Repository Interface
 * Defines data access operations for Generation Jobs
 */
export interface IJobRepository extends IRepository<GenerationJobEntity, string> {
  /**
   * Find job by ID
   */
  findById(id: string): Promise<GenerationJobEntity | null>;

  /**
   * Save (create or update) job
   */
  save(job: GenerationJobEntity): Promise<void>;

  /**
   * Delete job
   */
  delete(id: string): Promise<void>;

  /**
   * Find jobs by status
   */
  findByStatus(status: string): Promise<GenerationJobEntity[]>;

  /**
   * Find recent jobs (paginated)
   */
  findRecent(limit: number, offset: number): Promise<{
    jobs: GenerationJobEntity[];
    total: number;
  }>;

  /**
   * Find jobs by template ID
   */
  findByTemplateId(templateId: string): Promise<GenerationJobEntity[]>;

  /**
   * Find jobs by excel file ID
   */
  findByExcelFileId(excelFileId: string): Promise<GenerationJobEntity[]>;

  /**
   * Count jobs by status
   */
  countByStatus(status: string): Promise<number>;
}

/**
 * Template Repository Interface
 */
export interface ITemplateRepository {
  findById(id: string): Promise<TemplateEntity | null>;
  findAll(): Promise<TemplateEntity[]>;
  save(template: TemplateEntity): Promise<void>;
  delete(id: string): Promise<void>;
  exists(id: string): Promise<boolean>;
}

/**
 * Mapping Repository Interface
 */
export interface IMappingRepository {
  findById(id: string): Promise<MappingEntity | null>;
  findByTemplateId(templateId: string): Promise<MappingEntity[]>;
  save(mapping: MappingEntity): Promise<void>;
  delete(id: string): Promise<void>;
}

/**
 * Document Repository Interface
 */
export interface IDocumentRepository {
  findByJobId(jobId: string): Promise<DocumentEntity[]>;
  findById(id: string): Promise<DocumentEntity | null>;
  saveMultiple(documents: DocumentEntity[]): Promise<void>;
  deleteByJobId(jobId: string): Promise<void>;
}

// Placeholder entity types (to be defined later)
export interface TemplateEntity {
  id: string;
  name: string;
  filePath: string;
  placeholders: string[];
}

export interface MappingEntity {
  id: string;
  name: string;
  templateId: string;
  mappingConfig: Record<string, string>;
}

export interface DocumentEntity {
  id: string;
  jobId: string;
  rowIndex: number;
  fileName: string;
  filePath: string;
  fileSize: number | null;
  rowData: Record<string, unknown>;
}
