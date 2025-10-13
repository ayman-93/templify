import { NextRequest, NextResponse } from 'next/server';
import { generateDocumentRequestSchema } from '@/shared/validators/generate-document.schema';
import { handleApiError } from '@/shared/errors/api-error-handler';
import { GenerateDocumentsUseCase } from '@/core/use-cases/generate-documents/generate-documents.use-case';
import { StorageFactory } from '@/infrastructure/storage/storage-factory';
import { BullMQQueueAdapter } from '@/infrastructure/queue/bullmq-queue.adapter';
import { JobRepository } from '@/infrastructure/repositories/job.repository';
import { TemplateRepository } from '@/infrastructure/repositories/template.repository';
import { MappingRepository } from '@/infrastructure/repositories/mapping.repository';
import { ExcelParserAdapter } from '@/infrastructure/file-processors/excel-parser.adapter';

/**
 * POST /api/generate
 * Generate documents from template, mapping, and Excel data
 *
 * REFACTORED: Thin controller using Clean Architecture
 * - Validates input with Zod
 * - Delegates to GenerateDocumentsUseCase
 * - Returns structured response
 *
 * Before: 470 lines of mixed concerns
 * After: ~60 lines of HTTP handling only
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Parse and validate request body
    const body = await request.json();
    const validatedRequest = generateDocumentRequestSchema.parse(body);

    // 2. Create use case with dependencies
    const useCase = new GenerateDocumentsUseCase(
      StorageFactory.create(),
      new BullMQQueueAdapter(),
      new JobRepository(),
      new TemplateRepository(),
      new MappingRepository(),
      new ExcelParserAdapter()
    );

    // 3. Execute business logic
    const job = await useCase.execute(validatedRequest);

    // 4. Return response
    return NextResponse.json({
      jobId: job.id.value,
      status: job.status,
      totalRows: job.totalRows,
      message: 'Job queued for background processing',
      usePolling: validatedRequest.useQueue,
    });

  } catch (error) {
    // 5. Handle errors consistently
    return handleApiError(error);
  }
}
