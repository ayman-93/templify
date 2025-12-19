/**
 * Document Generation Store (Zustand)
 *
 * Centralized state management for document generation workflow.
 * Replaces 13+ useState hooks from the original component.
 *
 * Following Clean Architecture:
 * - State management layer
 * - Framework-independent
 * - Reusable across components
 */

import { create } from 'zustand';
import type { Document } from '@shared/lib/api/document-generation.api';

// ============================================================================
// Types
// ============================================================================

export type GenerationStatus = 'idle' | 'generating' | 'polling' | 'complete' | 'error';

export interface GenerationError {
  row: number;
  error: string;
}

export interface DocumentGenerationState {
  // Job tracking
  jobId: string | null;
  status: GenerationStatus;
  usePolling: boolean;

  // Progress
  progress: number;
  processedRows: number;
  totalRows: number;

  // Results
  generatedCount: number;
  documents: Document[];
  errors: GenerationError[];

  // UI state
  showDocuments: boolean;
  error: string | null;
}

export interface DocumentGenerationActions {
  // Generation workflow
  startGeneration: (jobId: string, totalRows: number, usePolling: boolean) => void;
  updateProgress: (progress: number, processedRows?: number) => void;
  setComplete: (data: {
    generatedCount: number;
    errors: GenerationError[];
    documents?: Document[];
  }) => void;
  setError: (error: string) => void;

  // Document management
  setDocuments: (documents: Document[]) => void;
  toggleDocuments: () => void;

  // Reset
  reset: () => void;
}

export type DocumentGenerationStore = DocumentGenerationState & DocumentGenerationActions;

// ============================================================================
// Initial State
// ============================================================================

const initialState: DocumentGenerationState = {
  jobId: null,
  status: 'idle',
  usePolling: false,
  progress: 0,
  processedRows: 0,
  totalRows: 0,
  generatedCount: 0,
  documents: [],
  errors: [],
  showDocuments: false,
  error: null,
};

// ============================================================================
// Store
// ============================================================================

export const useDocumentGenerationStore = create<DocumentGenerationStore>((set) => ({
  ...initialState,

  // Start generation
  startGeneration: (jobId, totalRows, usePolling) =>
    set({
      jobId,
      totalRows,
      usePolling,
      status: usePolling ? 'polling' : 'generating',
      progress: 0,
      processedRows: 0,
      generatedCount: 0,
      documents: [],
      errors: [],
      error: null,
      showDocuments: false,
    }),

  // Update progress
  updateProgress: (progress, processedRows) =>
    set((state) => ({
      progress,
      processedRows: processedRows ?? state.processedRows,
      status: state.status === 'idle' ? 'generating' : state.status,
    })),

  // Mark generation complete
  setComplete: ({ generatedCount, errors, documents }) =>
    set({
      status: 'complete',
      progress: 100,
      generatedCount,
      errors,
      documents: documents || [],
    }),

  // Set error
  setError: (error) =>
    set({
      status: 'error',
      error,
    }),

  // Set documents list
  setDocuments: (documents) =>
    set({ documents }),

  // Toggle documents visibility
  toggleDocuments: () =>
    set((state) => ({
      showDocuments: !state.showDocuments,
    })),

  // Reset to initial state
  reset: () => set(initialState),
}));

// ============================================================================
// Selectors (for optimized re-renders)
// ============================================================================

export const selectIsGenerating = (state: DocumentGenerationStore) =>
  state.status === 'generating' || state.status === 'polling';

export const selectIsComplete = (state: DocumentGenerationStore) =>
  state.status === 'complete';

export const selectHasError = (state: DocumentGenerationStore) =>
  state.status === 'error' || state.error !== null;

export const selectSuccessRate = (state: DocumentGenerationStore) =>
  state.totalRows > 0
    ? Math.round((state.generatedCount / state.totalRows) * 100)
    : 0;
