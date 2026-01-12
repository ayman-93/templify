/**
 * Documents Page
 *
 * Main page for viewing all generation jobs and their documents.
 * Following Clean Architecture with proper separation of concerns.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, FileText, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { JobListTable } from '@/components/documents/JobListTable';
import { JobsAPI } from '@shared/lib/api/jobs.api';
import { ipc } from '@/lib/ipc';
import type { JobListItem, JobStatus } from '@shared/types';
import { loggers } from '@shared/utils/logger';

const logger = loggers.ui;

// ============================================================================
// Component
// ============================================================================

export default function DocumentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // State
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination & filtering
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const limit = 10;
  const isMountedRef = useRef(true);

  // Fetch jobs - wrapped in useCallback with proper dependencies
  const fetchJobs = useCallback(async () => {
    if (!isMountedRef.current) return;

    setLoading(true);
    setError(null);

    try {
      const response = await JobsAPI.fetchJobs({
        page,
        limit,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        sortBy: 'createdAt',
        sortOrder,
      });

      if (!isMountedRef.current) return;

      setJobs(response.jobs);
      setTotalPages(response.pagination.totalPages);
      setTotal(response.pagination.total);
    } catch (err) {
      if (!isMountedRef.current) return;
      logger.error('Failed to fetch jobs', { error: err });
      setError(t('errors.fetchFailed'));
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [page, statusFilter, sortOrder, t]);

  // Track mount state
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Fetch on mount and when filters change
  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Poll for updates when there are processing jobs
  useEffect(() => {
    const hasActiveJobs = jobs.some(
      (j) => j.status === 'PROCESSING' || j.status === 'PAUSED'
    );
    if (!hasActiveJobs || loading) return;

    const interval = setInterval(() => {
      if (isMountedRef.current) {
        fetchJobs();
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [jobs, loading, fetchJobs]);

  // Handle job click
  const handleJobClick = (jobId: string) => {
    navigate(`/documents/${jobId}`);
  };

  // Handle job delete
  const handleDeleteJob = async (jobId: string) => {
    try {
      await JobsAPI.deleteJob(jobId);
      toast.success(t('documents.deleteSuccess'));
      fetchJobs();
    } catch (error) {
      toast.error(t('documents.deleteFailed'));
      logger.error('Failed to delete job', { error });
    }
  };

  // Handle job pause
  const handlePauseJob = async (jobId: string) => {
    try {
      await ipc.generation.pause(jobId);
      toast.success(t('documents.pauseSuccess'));
      fetchJobs();
    } catch (error) {
      toast.error(t('documents.pauseFailed'));
      logger.error('Failed to pause job', { error });
    }
  };

  // Handle job resume
  const handleResumeJob = async (jobId: string) => {
    try {
      await ipc.generation.resume(jobId);
      toast.success(t('documents.resumeSuccess'));
      fetchJobs();
    } catch (error) {
      toast.error(t('documents.resumeFailed'));
      logger.error('Failed to resume job', { error });
    }
  };

  // Handle pagination
  const handlePreviousPage = () => {
    if (page > 1) {
      setPage(page - 1);
    }
  };

  const handleNextPage = () => {
    if (page < totalPages) {
      setPage(page + 1);
    }
  };

  return (
    <div className="container mx-auto py-8 px-4">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2 flex items-center gap-3">
          <FileText className="h-10 w-10 text-primary" />
          {t('documents.title')}
        </h1>
        <p className="text-lg text-muted-foreground">
          {t('documents.description')}
        </p>
      </div>

      {/* Filters Card */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-xl">{t('documents.filters')}</CardTitle>
          <CardDescription>
            {t('documents.filterDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Status Filter */}
            <div>
              <label className="text-sm font-medium mb-2 block">{t('documents.status')}</label>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value as JobStatus | 'ALL');
                  setPage(1); // Reset to first page
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('documents.allStatuses')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('documents.allStatuses')}</SelectItem>
                  <SelectItem value="COMPLETED">{t('common.completed')}</SelectItem>
                  <SelectItem value="PROCESSING">{t('common.processing')}</SelectItem>
                  <SelectItem value="FAILED">{t('common.failed')}</SelectItem>
                  <SelectItem value="PENDING">{t('common.pending')}</SelectItem>
                  <SelectItem value="CANCELLED">{t('common.cancelled')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Sort Order */}
            <div>
              <label className="text-sm font-medium mb-2 block">{t('documents.sortByDate')}</label>
              <Select
                value={sortOrder}
                onValueChange={(value) => {
                  setSortOrder(value as 'asc' | 'desc');
                  setPage(1); // Reset to first page
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('documents.sortOrder')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="desc">{t('documents.newestFirst')}</SelectItem>
                  <SelectItem value="asc">{t('documents.oldestFirst')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Results Count */}
            <div>
              <label className="text-sm font-medium mb-2 block">{t('documents.results')}</label>
              <div className="flex items-center h-10 px-3 border rounded-md bg-muted/30">
                <span className="text-sm text-muted-foreground">
                  {t('documents.jobsFound', { count: total })}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Jobs Table */}
      <Card>
        {loading ? (
          <CardContent className="p-6">
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
              <p className="text-muted-foreground">{t('documents.loading')}</p>
            </div>
          </CardContent>
        ) : error ? (
          <CardContent className="p-6">
            <div className="text-center py-12">
              <p className="text-destructive mb-4">{error}</p>
              <Button onClick={fetchJobs} variant="outline">
                {t('common.tryAgain')}
              </Button>
            </div>
          </CardContent>
        ) : (
          <>
            <CardHeader>
              <CardDescription>
                {t('documents.showingCount', { count: jobs.length, total })}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <JobListTable
                jobs={jobs}
                onJobClick={handleJobClick}
                onDelete={handleDeleteJob}
                onPause={handlePauseJob}
                onResume={handleResumeJob}
              />

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6">
                  <div className="text-sm text-muted-foreground">
                    {t('documents.pageOf', { page, totalPages })}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handlePreviousPage}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4 me-1" />
                      {t('common.previous')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleNextPage}
                      disabled={page === totalPages}
                    >
                      {t('common.next')}
                      <ChevronRight className="h-4 w-4 ms-1" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
