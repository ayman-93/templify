/**
 * Document Generator (Refactored)
 *
 * Main orchestrator component for document generation workflow.
 *
 * REFACTORED: Clean Architecture implementation
 * - Before: 388 lines with mixed concerns
 * - After: ~100 lines of pure orchestration
 * - 13+ useState hooks → Zustand store
 * - Business logic → Custom hook
 * - UI sections → Focused child components
 *
 * Architecture:
 * - Uses useDocumentGeneration hook for business logic
 * - Composes child components for presentation
 * - No business logic in component
 * - Clean, maintainable, testable
 */

'use client';

import { useDocumentGeneration } from '@/hooks/use-document-generation';
import { GenerationSummaryCard } from './generation-summary-card';
import { GenerationControlCard } from './generation-control-card';
import { GenerationSuccessCard } from './generation-success-card';

// ============================================================================
// Types
// ============================================================================

export interface DocumentGeneratorProps {
  templateId: string;
  templateName: string;
  mappingId: string;
  mappingName: string;
  excelFilePath: string;
  excelRowCount: number;
  headerRowNumber: number;
  placeholders: string[];
  mapping: Record<string, string>;
}

// ============================================================================
// Component
// ============================================================================

export function DocumentGenerator({
  templateId,
  templateName,
  mappingId,
  mappingName,
  excelFilePath,
  excelRowCount,
  headerRowNumber,
  placeholders,
  mapping,
}: DocumentGeneratorProps) {
  // Use custom hook for all business logic
  const {
    generate,
    downloadAll,
    reset,
    isComplete,
  } = useDocumentGeneration({
    templateId,
    mappingId,
    excelFilePath,
    headerRowNumber,
  });

  return (
    <div className="space-y-6">
      {/* Summary Card - Always visible */}
      <GenerationSummaryCard
        templateName={templateName}
        mappingName={mappingName}
        excelRowCount={excelRowCount}
        placeholders={placeholders}
        mapping={mapping}
      />

      {/* Control Card - Show when not complete */}
      {!isComplete && (
        <GenerationControlCard
          excelRowCount={excelRowCount}
          onGenerate={generate}
        />
      )}

      {/* Success Card - Show when complete */}
      {isComplete && (
        <GenerationSuccessCard
          excelRowCount={excelRowCount}
          onDownloadAll={downloadAll}
          onReset={reset}
        />
      )}
    </div>
  );
}
