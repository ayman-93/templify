/**
 * Job List Table Component
 *
 * Displays generation jobs in a table with sorting and actions.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Eye,
  Download,
  FileText,
  FileSpreadsheet,
  Calendar,
  CheckCircle2,
  XCircle,
  Mail,
  Trash2,
  Pause,
  Play,
} from 'lucide-react';
import { JobStatusBadge } from './JobStatusBadge';
import type { JobListItem } from '@shared/types';
import { DocumentGenerationAPI } from '@shared/lib/api/document-generation.api';
import { loggers } from '@shared/utils/logger';

const logger = loggers.ui;

// ============================================================================
// Types
// ============================================================================

export interface JobListTableProps {
  jobs: JobListItem[];
  onJobClick?: (jobId: string) => void;
  onDelete?: (jobId: string) => Promise<void>;
  onPause?: (jobId: string) => Promise<void>;
  onResume?: (jobId: string) => Promise<void>;
}

// ============================================================================
// Component
// ============================================================================

export function JobListTable({ jobs, onJobClick, onDelete, onPause, onResume }: JobListTableProps) {
  const { t } = useTranslation();
  const [downloading, setDownloading] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pausing, setPausing] = useState<string | null>(null);

  const handleDownloadAll = async (jobId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setDownloading(jobId);
    try {
      await DocumentGenerationAPI.downloadAllDocuments(jobId);
    } catch (error) {
      logger.error('Download failed', { error });
    } finally {
      setDownloading(null);
    }
  };

  const handleDelete = async (jobId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setDeleting(jobId);
    try {
      await onDelete?.(jobId);
    } finally {
      setDeleting(null);
    }
  };

  const handlePause = async (jobId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setPausing(jobId);
    try {
      await onPause?.(jobId);
    } finally {
      setPausing(null);
    }
  };

  const handleResume = async (jobId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setPausing(jobId);
    try {
      await onResume?.(jobId);
    } finally {
      setPausing(null);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  if (jobs.length === 0) {
    return (
      <div className="text-center py-12 border rounded-lg bg-muted/30">
        <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold mb-2">{t('documents.noJobsFound')}</h3>
        <p className="text-sm text-muted-foreground">
          {t('documents.startGenerating')}
        </p>
      </div>
    );
  }

  return (
    <div className="border rounded-lg overflow-hidden">
      <Table>
        <TableHeader sticky>
          <TableRow>
            <TableHead>{t('documents.templateExcel')}</TableHead>
            <TableHead>{t('documents.status')}</TableHead>
            <TableHead>{t('documents.date')}</TableHead>
            <TableHead className="text-center">{t('nav.documents')}</TableHead>
            <TableHead className="text-center">{t('documents.successRate')}</TableHead>
            <TableHead className="text-end">{t('documents.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {jobs.map((job) => (
            <TableRow
              key={job.id}
              className="cursor-pointer hover:bg-muted/50"
              onClick={() => onJobClick?.(job.id)}
            >
              {/* Template & Excel File */}
              <TableCell>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <span className="font-medium">{job.template.name}</span>
                  </div>
                  {job.excelFile && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <FileSpreadsheet className="h-3 w-3" />
                      <span>{job.excelFile.name}</span>
                    </div>
                  )}
                </div>
              </TableCell>

              {/* Status */}
              <TableCell>
                <div className="space-y-2">
                  <JobStatusBadge status={job.status} />
                  {(job.status === 'PROCESSING' || job.status === 'PAUSED') && (
                    <div className="flex items-center gap-2 min-w-[120px]">
                      <Progress value={job.progress} className="h-2 flex-1" />
                      <span className="text-xs text-muted-foreground w-8">{job.progress}%</span>
                    </div>
                  )}
                </div>
              </TableCell>

              {/* Date */}
              <TableCell>
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-3 w-3 text-muted-foreground" />
                  <span>{formatDate(job.createdAt)}</span>
                </div>
              </TableCell>

              {/* Documents Count */}
              <TableCell className="text-center">
                <div className="flex items-center justify-center gap-1">
                  <Badge variant="outline">
                    {job.documentCount === 1 ? t('documents.doc', { count: job.documentCount }) : t('documents.docs', { count: job.documentCount })}
                  </Badge>
                </div>
              </TableCell>

              {/* Success Rate */}
              <TableCell className="text-center">
                <div className="flex items-center justify-center gap-2">
                  <div className="flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-green-600" />
                    <span className="text-sm font-medium">{job.successfulDocs}</span>
                  </div>
                  {job.errorCount > 0 && (
                    <div className="flex items-center gap-1">
                      <XCircle className="h-3 w-3 text-red-600" />
                      <span className="text-sm font-medium text-red-600">
                        {job.errorCount}
                      </span>
                    </div>
                  )}
                  <Badge
                    variant={job.successRate >= 80 ? 'default' : 'destructive'}
                    className="ms-2"
                  >
                    {job.successRate}%
                  </Badge>
                </div>
              </TableCell>

              {/* Actions */}
              <TableCell className="text-end">
                <div className="flex items-center justify-end gap-1">
                  <Link to={`/documents/${job.id}`} onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="sm" title={t('documents.viewDetails')} aria-label={t('documents.viewDetails')}>
                      <Eye className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => handleDownloadAll(job.id, e)}
                    disabled={downloading === job.id || job.documentCount === 0}
                    title={t('documents.downloadAll')}
                    aria-label={t('documents.downloadAll')}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  <Link
                    to={`/documents/${job.id}?action=email`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={job.documentCount === 0 || job.status !== 'COMPLETED'}
                      title={t('documents.emailDocuments')}
                      aria-label={t('documents.emailDocuments')}
                    >
                      <Mail className="h-4 w-4" />
                    </Button>
                  </Link>
                  {/* Pause button - show for PROCESSING jobs */}
                  {job.status === 'PROCESSING' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => handlePause(job.id, e)}
                      disabled={pausing === job.id}
                      title={t('common.pause')}
                      aria-label={t('common.pause')}
                      className="text-amber-600 hover:text-amber-600"
                    >
                      <Pause className="h-4 w-4" />
                    </Button>
                  )}
                  {/* Resume button - show for PAUSED jobs */}
                  {job.status === 'PAUSED' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => handleResume(job.id, e)}
                      disabled={pausing === job.id}
                      title={t('common.resume')}
                      aria-label={t('common.resume')}
                      className="text-green-600 hover:text-green-600"
                    >
                      <Play className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => handleDelete(job.id, e)}
                    disabled={deleting === job.id}
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
