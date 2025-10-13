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
  // Get state from store
  const isGenerating = useDocumentGenerationStore(selectIsGenerating);
  const status = useDocumentGenerationStore((state) => state.status);
  const progress = useDocumentGenerationStore((state) => state.progress);
  const error = useDocumentGenerationStore((state) => state.error);
  const usePolling = useDocumentGenerationStore((state) => state.usePolling);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Generate Documents</CardTitle>
        <CardDescription>
          Click the button below to start generating {excelRowCount} documents
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Display */}
        {isGenerating && (
          <div className="space-y-3">
            {/* Polling Status */}
            {usePolling && status === 'polling' && (
              <div className="flex items-center space-x-2 text-sm text-primary">
                <Clock className="h-4 w-4 animate-pulse" />
                <span>
                  {status === 'PENDING'
                    ? 'Job queued - waiting to process...'
                    : `Processing documents... ${progress}% complete`}
                </span>
              </div>
            )}

            {/* Progress Bar */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {usePolling ? 'Processing in background...' : 'Generating documents...'}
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
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4 mr-2" />
              Generate {excelRowCount} Documents
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
