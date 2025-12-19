import { describe, it, expect, beforeEach } from "vitest";
import { act } from "@testing-library/react";
import {
  useDocumentGenerationStore,
  selectIsGenerating,
  selectIsComplete,
  selectHasError,
  selectSuccessRate,
  type DocumentGenerationStore,
} from "@/store/document-generation.store";

// ============================================================================
// Test Suite: Document Generation Store
// ============================================================================

describe("Document Generation Store", () => {
  // Reset store before each test
  beforeEach(() => {
    act(() => {
      useDocumentGenerationStore.getState().reset();
    });
  });

  // --------------------------------------------------------------------------
  // Initial State Tests
  // --------------------------------------------------------------------------

  describe("Initial State", () => {
    it("should have correct initial state", () => {
      const state = useDocumentGenerationStore.getState();

      expect(state.jobId).toBeNull();
      expect(state.status).toBe("idle");
      expect(state.usePolling).toBe(false);
      expect(state.progress).toBe(0);
      expect(state.processedRows).toBe(0);
      expect(state.totalRows).toBe(0);
      expect(state.generatedCount).toBe(0);
      expect(state.documents).toEqual([]);
      expect(state.errors).toEqual([]);
      expect(state.showDocuments).toBe(false);
      expect(state.error).toBeNull();
    });

    it("reset() should return to initial state", () => {
      const store = useDocumentGenerationStore.getState();

      // Modify state
      act(() => {
        store.startGeneration("test-job", 100, true);
        store.updateProgress(50, 50);
        store.setError("Test error");
      });

      // Reset
      act(() => {
        useDocumentGenerationStore.getState().reset();
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.jobId).toBeNull();
      expect(state.status).toBe("idle");
      expect(state.progress).toBe(0);
      expect(state.error).toBeNull();
    });
  });

  // --------------------------------------------------------------------------
  // Action Tests
  // --------------------------------------------------------------------------

  describe("Actions", () => {
    it("startGeneration() should set jobId, totalRows, and status", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 50, false);
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.jobId).toBe("job-123");
      expect(state.totalRows).toBe(50);
      expect(state.status).toBe("generating");
      expect(state.usePolling).toBe(false);
      expect(state.progress).toBe(0);
      expect(state.processedRows).toBe(0);
      expect(state.generatedCount).toBe(0);
      expect(state.documents).toEqual([]);
      expect(state.errors).toEqual([]);
      expect(state.error).toBeNull();
    });

    it("startGeneration() with usePolling=true should set status to polling", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-456", 100, true);
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.status).toBe("polling");
      expect(state.usePolling).toBe(true);
    });

    it("updateProgress() should update progress and processedRows", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
      });

      act(() => {
        useDocumentGenerationStore.getState().updateProgress(75, 75);
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.progress).toBe(75);
      expect(state.processedRows).toBe(75);
    });

    it("updateProgress() without processedRows should keep existing value", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
        useDocumentGenerationStore.getState().updateProgress(50, 50);
      });

      act(() => {
        useDocumentGenerationStore.getState().updateProgress(75);
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.progress).toBe(75);
      expect(state.processedRows).toBe(50); // Unchanged
    });

    it("setComplete() should set generatedCount, errors, and status to complete", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
      });

      const testDocuments = [
        { id: "doc-1", fileName: "doc1.pdf", filePath: "/path/doc1.pdf" },
        { id: "doc-2", fileName: "doc2.pdf", filePath: "/path/doc2.pdf" },
      ];
      const testErrors = [{ row: 5, error: "Failed to generate" }];

      act(() => {
        useDocumentGenerationStore.getState().setComplete({
          generatedCount: 99,
          errors: testErrors,
          documents: testDocuments,
        });
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.status).toBe("complete");
      expect(state.progress).toBe(100);
      expect(state.generatedCount).toBe(99);
      expect(state.errors).toEqual(testErrors);
      expect(state.documents).toEqual(testDocuments);
    });

    it("setError() should set error message and status to error", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
      });

      act(() => {
        useDocumentGenerationStore.getState().setError("Generation failed");
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.status).toBe("error");
      expect(state.error).toBe("Generation failed");
    });

    it("setDocuments() should update documents array", () => {
      const documents = [
        { id: "doc-1", fileName: "doc1.pdf", filePath: "/path/doc1.pdf" },
      ];

      act(() => {
        useDocumentGenerationStore.getState().setDocuments(documents);
      });

      const state = useDocumentGenerationStore.getState();
      expect(state.documents).toEqual(documents);
    });

    it("toggleDocuments() should toggle showDocuments flag", () => {
      expect(useDocumentGenerationStore.getState().showDocuments).toBe(false);

      act(() => {
        useDocumentGenerationStore.getState().toggleDocuments();
      });
      expect(useDocumentGenerationStore.getState().showDocuments).toBe(true);

      act(() => {
        useDocumentGenerationStore.getState().toggleDocuments();
      });
      expect(useDocumentGenerationStore.getState().showDocuments).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  // Selector Tests
  // --------------------------------------------------------------------------

  describe("Selectors", () => {
    it("selectIsGenerating should return true for generating status", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectIsGenerating(state)).toBe(true);
    });

    it("selectIsGenerating should return true for polling status", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, true);
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectIsGenerating(state)).toBe(true);
    });

    it("selectIsGenerating should return false for idle status", () => {
      const state = useDocumentGenerationStore.getState();
      expect(selectIsGenerating(state)).toBe(false);
    });

    it("selectIsGenerating should return false for complete status", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
        useDocumentGenerationStore.getState().setComplete({
          generatedCount: 100,
          errors: [],
        });
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectIsGenerating(state)).toBe(false);
    });

    it("selectIsComplete should return true for complete status", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
        useDocumentGenerationStore.getState().setComplete({
          generatedCount: 100,
          errors: [],
        });
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectIsComplete(state)).toBe(true);
    });

    it("selectIsComplete should return false for non-complete status", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectIsComplete(state)).toBe(false);
    });

    it("selectHasError should return true for error status", () => {
      act(() => {
        useDocumentGenerationStore.getState().setError("Something went wrong");
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectHasError(state)).toBe(true);
    });

    it("selectHasError should return true when error message exists", () => {
      // Manually set error without changing status
      const state: DocumentGenerationStore = {
        ...useDocumentGenerationStore.getState(),
        status: "generating",
        error: "Some error",
      } as DocumentGenerationStore;

      expect(selectHasError(state)).toBe(true);
    });

    it("selectHasError should return false when no error", () => {
      const state = useDocumentGenerationStore.getState();
      expect(selectHasError(state)).toBe(false);
    });

    it("selectSuccessRate should calculate percentage correctly", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 100, false);
        useDocumentGenerationStore.getState().setComplete({
          generatedCount: 95,
          errors: [
            { row: 1, error: "error1" },
            { row: 2, error: "error2" },
            { row: 3, error: "error3" },
            { row: 4, error: "error4" },
            { row: 5, error: "error5" },
          ],
        });
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectSuccessRate(state)).toBe(95);
    });

    it("selectSuccessRate should return 0 when totalRows is 0", () => {
      const state = useDocumentGenerationStore.getState();
      expect(selectSuccessRate(state)).toBe(0);
    });

    it("selectSuccessRate should return 100 for perfect generation", () => {
      act(() => {
        useDocumentGenerationStore
          .getState()
          .startGeneration("job-123", 50, false);
        useDocumentGenerationStore.getState().setComplete({
          generatedCount: 50,
          errors: [],
        });
      });

      const state = useDocumentGenerationStore.getState();
      expect(selectSuccessRate(state)).toBe(100);
    });
  });
});
