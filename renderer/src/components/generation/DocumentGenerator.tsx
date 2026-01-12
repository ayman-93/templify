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

import { useEffect, useState } from 'react';
import { useDocumentGeneration } from '@/hooks/use-document-generation';
import { GenerationSummaryCard } from './GenerationSummaryCard';
import { GenerationControlCard } from './GenerationControlCard';
import { GenerationSuccessCard } from './GenerationSuccessCard';
import { ipc } from '@/lib/ipc';
import { loggers } from '@shared/utils/logger';
import type { ConverterInfo } from '@shared/types';

// ============================================================================
// Types
// ============================================================================

export interface DocumentGeneratorProps {
  templateId: string;
  templateName: string;
  mappingId: string;
  mappingName: string;
  excelFileId: string;
  excelRowCount: number;
  headerRowNumber: number;
  placeholders: string[];
  mapping: Record<string, string>;
  emailColumn?: string;
  phoneColumn?: string;
}

// ============================================================================
// Component
// ============================================================================

export function DocumentGenerator({
  templateId,
  templateName,
  mappingId,
  mappingName,
  excelFileId,
  excelRowCount,
  headerRowNumber,
  placeholders,
  mapping,
  emailColumn,
  phoneColumn,
}: DocumentGeneratorProps) {
  // Converter info state
  const [converterInfo, setConverterInfo] = useState<ConverterInfo | null>(null);

  // Fetch converter info on mount
  useEffect(() => {
    ipc.system.getConverterInfo<ConverterInfo>()
      .then(setConverterInfo)
      .catch((err) => loggers.generation.error('Failed to get converter info', { error: err }));
  }, []);

  // Use custom hook for all business logic
  const {
    generate,
    downloadAll,
    reset,
    isComplete,
  } = useDocumentGeneration({
    templateId,
    mappingId,
    excelFileId,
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
        converterInfo={converterInfo}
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
          onDownloadAll={downloadAll}
          onReset={reset}
          mapping={mapping}
          emailColumn={emailColumn}
          phoneColumn={phoneColumn}
        />
      )}
    </div>
  );
}
