/**
 * Job List Table Component
 *
 * Displays generation jobs in a table with sorting and actions.
 */

import { useState } from 'react';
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
import {
  Eye,
  Download,
  FileText,
  FileSpreadsheet,
  Calendar,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { JobStatusBadge } from './job-status-badge';
import type { JobListItem } from '@shared/shared/types';
import { DocumentGenerationAPI } from '@shared/lib/api/document-generation.api';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.ui;

// ============================================================================
// Types
// ============================================================================

export interface JobListTableProps {
  jobs: JobListItem[];
  onJobClick?: (jobId: string) => void;
}

// ============================================================================
// Component
// ============================================================================

export function JobListTable({ jobs, onJobClick }: JobListTableProps) {
  const [downloading, setDownloading] = useState<string | null>(null);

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
        <h3 className="text-lg font-semibold mb-2">No Generation Jobs Found</h3>
        <p className="text-sm text-muted-foreground">
          Start generating documents to see them here
        </p>
      </div>
    );
  }

  return (
    <div className="border rounded-lg overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Template & Excel File</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Date</TableHead>
            <TableHead className="text-center">Documents</TableHead>
            <TableHead className="text-center">Success Rate</TableHead>
            <TableHead className="text-right">Actions</TableHead>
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
                <JobStatusBadge status={job.status} />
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
                    {job.documentCount} {job.documentCount === 1 ? 'doc' : 'docs'}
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
                    className="ml-2"
                  >
                    {job.successRate}%
                  </Badge>
                </div>
              </TableCell>

              {/* Actions */}
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1">
                  <Link to={`/documents/${job.id}`} onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="sm" title="View Details">
                      <Eye className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => handleDownloadAll(job.id, e)}
                    disabled={downloading === job.id || job.documentCount === 0}
                    title="Download All"
                  >
                    <Download className="h-4 w-4" />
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
