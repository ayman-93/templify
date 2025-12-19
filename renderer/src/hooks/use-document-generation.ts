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

import { useCallback, useEffect, useRef } from 'react';
import { DocumentGenerationAPI, type GenerateDocumentsRequest, type Document } from '@shared/lib/api/document-generation.api';
import { useDocumentGenerationStore } from '@/store/document-generation.store';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.ui;

// ============================================================================
// Types
// ============================================================================

export interface UseDocumentGenerationParams {
  templateId: string;
  mappingId: string;
  excelFileId: string;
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
  documents: Document[];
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

  // Ref to track if completion was already handled
  const completionHandledRef = useRef(false);

  // Fetch documents list from API
  const fetchDocuments = useCallback(async (fetchJobId: string) => {
    try {
      const docs = await DocumentGenerationAPI.fetchJobDocuments(fetchJobId);
      setDocuments(docs);
    } catch (error) {
      logger.error('Failed to fetch documents', { error });
    }
  }, [setDocuments]);

  // Setup job progress polling
  useEffect(() => {
    // Only poll if enabled and job is in progress
    if (!usePolling || !jobId || status === 'complete' || status === 'error') {
      return;
    }

    // Reset completion flag when new job starts
    completionHandledRef.current = false;

    let isMounted = true;

    const pollProgress = async () => {
      if (!isMounted) return;

      try {
        const progressData = await DocumentGenerationAPI.fetchJobProgress(jobId);

        if (!isMounted) return;

        // Update progress in store
        updateProgress(progressData.progress, progressData.processedRows);

        // Handle completion
        if (progressData.isComplete && !completionHandledRef.current) {
          completionHandledRef.current = true;

          // Parse errors if any
          let parsedErrors: Array<{ row: number; error: string }> = [];
          try {
            if (progressData.errorMessage) {
              parsedErrors = JSON.parse(progressData.errorMessage);
            }
          } catch {
            // Ignore parse errors
          }

          // Mark generation complete
          setComplete({
            generatedCount: progressData.processedRows,
            errors: parsedErrors,
          });

          // Fetch documents list
          await fetchDocuments(jobId);
        }
      } catch (err) {
        if (!isMounted) return;

        logger.error('Polling error', { error: err });
        // Only set error if it's not a "job not found" (which means it completed)
        if (err instanceof Error && !err.message.includes('not found')) {
          setError(err.message);
        }
      }
    };

    // Poll immediately, then every 2 seconds
    pollProgress();
    const interval = setInterval(pollProgress, 2000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [jobId, usePolling, status, updateProgress, setComplete, setError, fetchDocuments]);

  // Main generation function (replaces handleGenerate)
  const generate = useCallback(async () => {
    try {
      const request: GenerateDocumentsRequest = {
        templateId: params.templateId,
        mappingId: params.mappingId,
        excelFileId: params.excelFileId,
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
      logger.error('Generation error', { error: err });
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
