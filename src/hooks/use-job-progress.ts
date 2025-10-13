import { useState, useEffect, useRef, useCallback } from 'react';

export interface JobProgress {
  jobId: string;
  status: string;
  progress: number;
  totalRows: number;
  processedRows: number;
  errorMessage: string | null;
  isComplete: boolean;
}

export interface UseJobProgressOptions {
  jobId: string | null;
  enabled?: boolean;
  pollInterval?: number; // milliseconds
  onComplete?: (job: JobProgress) => void;
  onError?: (error: string) => void;
}

export function useJobProgress({
  jobId,
  enabled = true,
  pollInterval = 2000,
  onComplete,
  onError,
}: UseJobProgressOptions) {
  const [progress, setProgress] = useState<JobProgress | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const completedRef = useRef(false);

  const fetchProgress = useCallback(async () => {
    if (!jobId || !enabled) return;

    try {
      const response = await fetch(`/api/generate/${jobId}/progress`);

      if (!response.ok) {
        throw new Error('Failed to fetch progress');
      }

      const data = await response.json();
      setProgress(data);
      setError(null);

      // Check if job is complete
      if (data.isComplete && !completedRef.current) {
        completedRef.current = true;
        setIsPolling(false);

        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }

        if (onComplete) {
          onComplete(data);
        }
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Unknown error';
      setError(errorMessage);

      if (onError) {
        onError(errorMessage);
      }
    }
  }, [jobId, enabled, onComplete, onError]);

  // Start polling
  useEffect(() => {
    if (!jobId || !enabled) {
      setIsPolling(false);
      return;
    }

    // Reset completion flag when jobId changes
    completedRef.current = false;
    setIsPolling(true);

    // Fetch immediately
    fetchProgress();

    // Set up polling interval
    intervalRef.current = setInterval(fetchProgress, pollInterval);

    // Cleanup
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setIsPolling(false);
    };
  }, [jobId, enabled, pollInterval, fetchProgress]);

  // Manual refresh
  const refresh = useCallback(() => {
    fetchProgress();
  }, [fetchProgress]);

  // Stop polling manually
  const stopPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsPolling(false);
  }, []);

  return {
    progress,
    isPolling,
    error,
    refresh,
    stopPolling,
  };
}
