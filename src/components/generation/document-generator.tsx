'use client';

import { useState, useEffect } from 'react';
import { useJobProgress } from '@/hooks/use-job-progress';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  FileText,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileDown,
  Table2,
  Clock,
} from 'lucide-react';

interface DocumentGeneratorProps {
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
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationComplete, setGenerationComplete] = useState(false);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [usePolling, setUsePolling] = useState(false);
  const [error, setError] = useState<string>('');
  const [generatedCount, setGeneratedCount] = useState(0);
  const [errors, setErrors] = useState<any[]>([]);

  // Use job progress polling hook
  const { progress: jobProgress, isPolling } = useJobProgress({
    jobId: currentJobId,
    enabled: usePolling && isGenerating,
    pollInterval: 2000,
    onComplete: (job) => {
      setIsGenerating(false);
      setGenerationComplete(true);
      setGeneratedCount(job.processedRows);

      // Parse errors if any
      try {
        if (job.errorMessage) {
          const parsedErrors = JSON.parse(job.errorMessage);
          setErrors(parsedErrors);
        }
      } catch {
        // Ignore parse errors
      }
    },
    onError: (err) => {
      setError(err);
      setIsGenerating(false);
    },
  });

  // Calculate progress
  const progress = jobProgress?.progress || 0;

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError('');
    setErrors([]);
    setGeneratedCount(0);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          templateId,
          mappingId,
          excelFilePath,
          headerRowNumber,
          outputFormat: 'docx',
          useQueue: true,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setCurrentJobId(data.jobId);

        // Check if we should poll for progress
        if (data.usePolling) {
          setUsePolling(true);
          // Polling will handle completion
        } else {
          // Immediate completion
          setGeneratedCount(data.generatedFiles || 0);
          setErrors(data.errors || []);
          setGenerationComplete(true);
          setIsGenerating(false);

          if (data.errors && data.errors.length > 0) {
            setError(
              `Generated ${data.generatedFiles} documents with ${data.errors.length} errors`
            );
          }
        }
      } else {
        setError(data.error || 'Failed to generate documents');
        setIsGenerating(false);
      }
    } catch (err) {
      console.error('Generation error:', err);
      setError('Failed to generate documents');
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (currentJobId) {
      window.location.href = `/api/generate/${currentJobId}/download`;
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Card */}
      <Card>
        <CardHeader>
          <CardTitle>Generation Summary</CardTitle>
          <CardDescription>Review your configuration before generating documents</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Template</span>
              </div>
              <p className="text-sm text-muted-foreground">{templateName}</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <Table2 className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Mapping</span>
              </div>
              <p className="text-sm text-muted-foreground">{mappingName}</p>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium">Total Rows</span>
              <p className="text-2xl font-bold text-primary">{excelRowCount}</p>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium">Documents to Generate</span>
              <p className="text-2xl font-bold text-primary">{excelRowCount}</p>
            </div>
          </div>

          <div className="border-t pt-4">
            <p className="text-sm font-medium mb-2">Placeholder Mappings</p>
            <div className="grid grid-cols-2 gap-2">
              {placeholders.map((placeholder) => (
                <div
                  key={placeholder}
                  className="flex items-center space-x-2 text-xs p-2 bg-muted rounded"
                >
                  <Badge variant="secondary" className="font-mono text-xs">
                    {placeholder}
                  </Badge>
                  <span className="text-muted-foreground/60">→</span>
                  <span className="text-foreground/90">{mapping[placeholder]}</span>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Generation Control */}
      {!generationComplete && (
        <Card>
          <CardHeader>
            <CardTitle>Generate Documents</CardTitle>
            <CardDescription>
              Click the button below to start generating {excelRowCount} documents
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isGenerating && (
              <div className="space-y-3">
                {usePolling && jobProgress && (
                  <div className="flex items-center space-x-2 text-sm text-primary">
                    <Clock className="h-4 w-4 animate-pulse" />
                    <span>
                      {jobProgress.status === 'PENDING'
                        ? 'Job queued - waiting to process...'
                        : `Processing row ${jobProgress.processedRows} of ${jobProgress.totalRows}...`}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {usePolling ? 'Processing in background...' : 'Generating documents...'}
                  </span>
                  <span className="font-medium">{progress}%</span>
                </div>
                <Progress value={progress} className="h-2" />
              </div>
            )}

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <Button
              onClick={handleGenerate}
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
      )}

      {/* Success Card */}
      {generationComplete && (
        <Card className="border-accent bg-accent">
          <CardHeader>
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="h-6 w-6 text-primary" />
              <CardTitle className="text-accent-foreground dark:text-foreground">Generation Complete!</CardTitle>
            </div>
            <CardDescription className="text-muted-foreground">
              Your documents have been generated successfully
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center p-4 bg-card rounded-lg border">
                <p className="text-sm text-muted-foreground mb-1">Total Generated</p>
                <p className="text-3xl font-bold text-primary">{generatedCount}</p>
              </div>
              <div className="text-center p-4 bg-card rounded-lg border">
                <p className="text-sm text-muted-foreground mb-1">Success Rate</p>
                <p className="text-3xl font-bold text-primary">
                  {Math.round((generatedCount / excelRowCount) * 100)}%
                </p>
              </div>
              <div className="text-center p-4 bg-card rounded-lg border">
                <p className="text-sm text-muted-foreground mb-1">Errors</p>
                <p className="text-3xl font-bold text-red-600">{errors.length}</p>
              </div>
            </div>

            {errors.length > 0 && (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <p className="font-medium mb-1">Some documents failed to generate:</p>
                  <ul className="list-disc list-inside text-xs space-y-1">
                    {errors.slice(0, 5).map((err: any, idx: number) => (
                      <li key={idx}>
                        Row {err.row}: {err.error}
                      </li>
                    ))}
                    {errors.length > 5 && (
                      <li className="text-muted-foreground">
                        ...and {errors.length - 5} more errors
                      </li>
                    )}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <Button onClick={handleDownload} className="w-full" size="lg">
              <Download className="h-4 w-4 mr-2" />
              Download All Documents (ZIP)
            </Button>

            <Button
              variant="outline"
              onClick={() => {
                setGenerationComplete(false);
                setCurrentJobId(null);
                setUsePolling(false);
                setGeneratedCount(0);
                setErrors([]);
              }}
              className="w-full"
            >
              Generate New Batch
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
