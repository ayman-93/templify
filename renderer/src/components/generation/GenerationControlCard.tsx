/**
 * Generation Control Card
 *
 * Component for document generation control and progress display.
 * Extracted from document-generator.tsx (lines 226-284)
 *
 * Following Clean Architecture:
 * - Presentation layer with store integration
 * - User interaction handling
 * - Progress visualization
 */

'use client';

import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, FileDown, AlertCircle, Clock } from 'lucide-react';
import { useDocumentGenerationStore, selectIsGenerating } from '@/store/document-generation.store';

// ============================================================================
// Types
// ============================================================================

export interface GenerationControlCardProps {
  excelRowCount: number;
  onGenerate: () => Promise<void>;
}

// ============================================================================
// Component
// ============================================================================

export function GenerationControlCard({
  excelRowCount,
  onGenerate,
}: GenerationControlCardProps) {
  const { t } = useTranslation();

  // Get state from store
  const isGenerating = useDocumentGenerationStore(selectIsGenerating);
  const status = useDocumentGenerationStore((state) => state.status);
  const progress = useDocumentGenerationStore((state) => state.progress);
  const error = useDocumentGenerationStore((state) => state.error);
  const usePolling = useDocumentGenerationStore((state) => state.usePolling);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('generation.title')}</CardTitle>
        <CardDescription>
          {t('generation.description', { count: excelRowCount })}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Display */}
        {isGenerating && (
          <div className="space-y-3">
            {/* Polling Status */}
            {usePolling && status === 'polling' && (
              <div className="flex items-center gap-2 text-sm text-primary">
                <Clock className="h-4 w-4 animate-pulse" />
                <span>
                  {progress === 0
                    ? t('generation.jobQueued')
                    : t('generation.processing', { progress })}
                </span>
              </div>
            )}

            {/* Progress Bar */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {usePolling ? t('generation.processingBackground') : t('generation.generatingDocuments')}
              </span>
              <span className="font-medium">{progress}%</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        )}

        {/* Error Display */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Generate Button */}
        <Button
          onClick={onGenerate}
          disabled={isGenerating}
          className="w-full"
          size="lg"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 me-2 animate-spin" />
              {t('generation.generating')}
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4 me-2" />
              {t('generation.generateButton', { count: excelRowCount })}
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
