/**
 * Document Generation Hook
 *
 * Custom hook for document generation workflow orchestration.
 * Combines API client, store, and progress polling.
 *
 * Following Clean Architecture:
 * - Use case layer (business logic)
 * - Framework-independent orchestration
 * - Testable without React components
 *
 * Replaces business logic from document-generator.tsx
 */

import { useCallback, useEffect } from 'react';
import { DocumentGenerationAPI, type GenerateDocumentsRequest } from '@/lib/api/document-generation.api';
import { useDocumentGenerationStore } from '@/store/document-generation.store';
import { useJobProgress } from './use-job-progress';

// ============================================================================
// Types
// ============================================================================

export interface UseDocumentGenerationParams {
  templateId: string;
  mappingId: string;
  excelFilePath: string;
  headerRowNumber?: number;
}

export interface UseDocumentGenerationReturn {
  // Actions
  generate: () => Promise<void>;
  downloadAll: () => void;
  reset: () => void;

  // State (from store)
  jobId: string | null;
  status: string;
  progress: number;
  isGenerating: boolean;
  isComplete: boolean;
  error: string | null;
  generatedCount: number;
  errors: Array<{ row: number; error: string }>;
  documents: any[];
  showDocuments: boolean;
}

// ============================================================================
// Hook
// ============================================================================

export function useDocumentGeneration(
  params: UseDocumentGenerationParams
): UseDocumentGenerationReturn {
  // Get store state and actions
  const store = useDocumentGenerationStore();

  const {
    jobId,
    status,
    progress,
    error,
    generatedCount,
    errors,
    documents,
    showDocuments,
    usePolling,
    startGeneration,
    updateProgress,
    setComplete,
    setError,
    setDocuments,
    reset,
  } = store;

  // Setup job progress polling
  const { progress: jobProgress } = useJobProgress({
    jobId,
    enabled: usePolling && (status === 'polling' || status === 'generating'),
    pollInterval: 2000,
    onComplete: async (job) => {
      // Parse errors if any
      let parsedErrors: Array<{ row: number; error: string }> = [];
      try {
        if (job.errorMessage) {
          parsedErrors = JSON.parse(job.errorMessage);
        }
      } catch {
        // Ignore parse errors
      }

      // Mark generation complete
      setComplete({
        generatedCount: job.processedRows,
        errors: parsedErrors,
      });

      // Fetch documents list
      if (job.jobId) {
        await fetchDocuments(job.jobId);
      }
    },
    onError: (err) => {
      setError(err);
    },
  });

  // Sync progress from polling hook
  useEffect(() => {
    if (jobProgress && usePolling) {
      updateProgress(jobProgress.progress, jobProgress.processedRows);
    }
  }, [jobProgress, usePolling, updateProgress]);

  // Fetch documents list from API
  const fetchDocuments = useCallback(async (fetchJobId: string) => {
    try {
      const docs = await DocumentGenerationAPI.fetchJobDocuments(fetchJobId);
      setDocuments(docs);
    } catch (error) {
      console.error('Failed to fetch documents:', error);
    }
  }, [setDocuments]);

  // Main generation function (replaces handleGenerate)
  const generate = useCallback(async () => {
    try {
      const request: GenerateDocumentsRequest = {
        templateId: params.templateId,
        mappingId: params.mappingId,
        excelFilePath: params.excelFilePath,
        headerRowNumber: params.headerRowNumber || 1,
        outputFormat: 'docx',
        useQueue: true,
      };

      const response = await DocumentGenerationAPI.generateDocuments(request);

      // Start generation in store
      startGeneration(response.jobId, response.totalRows, response.usePolling);

      // If not polling (immediate completion)
      if (!response.usePolling) {
        setComplete({
          generatedCount: response.generatedFiles || 0,
          errors: response.errors || [],
        });

        if (response.errors && response.errors.length > 0) {
          setError(
            `Generated ${response.generatedFiles} documents with ${response.errors.length} errors`
          );
        }

        // Fetch documents list
        await fetchDocuments(response.jobId);
      }
    } catch (err) {
      console.error('Generation error:', err);
      setError(
        err instanceof Error ? err.message : 'Failed to generate documents'
      );
    }
  }, [
    params,
    startGeneration,
    setComplete,
    setError,
    fetchDocuments,
  ]);

  // Download all documents as ZIP
  const downloadAll = useCallback(() => {
    if (jobId) {
      DocumentGenerationAPI.downloadAllDocuments(jobId);
    }
  }, [jobId]);

  // Computed state
  const isGenerating = status === 'generating' || status === 'polling';
  const isComplete = status === 'complete';

  return {
    // Actions
    generate,
    downloadAll,
    reset,

    // State
    jobId,
    status,
    progress,
    isGenerating,
    isComplete,
    error,
    generatedCount,
    errors,
    documents,
    showDocuments,
  };
}
