/**
 * Job Details Page
 *
 * Displays details of a specific generation job with its documents.
 * Following Clean Architecture patterns.
 */

import { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Loader2,
  ArrowLeft,
  FileText,
  FileSpreadsheet,
  Calendar,
  Download,
  AlertCircle,
} from 'lucide-react';
import { JobStatusBadge } from '@/components/documents/job-status-badge';
import { DocumentList } from '@/components/generation/document-list';
import { JobsAPI } from '@shared/lib/api/jobs.api';
import { DocumentGenerationAPI } from '@shared/lib/api/document-generation.api';
import type { JobListItem } from '@shared/shared/types';
import type { Document } from '@shared/lib/api/document-generation.api';
import { useNotification } from '@/hooks/use-notification';
import { loggers } from '@shared/shared/utils/logger';

const logger = loggers.ui;

// ============================================================================
// Component
// ============================================================================

export default function JobDetailsPage() {
  const navigate = useNavigate();
  const { jobId } = useParams<{ jobId: string }>();

  // State
  const [job, setJob] = useState<JobListItem | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const { error: showError } = useNotification();

  // Fetch job details
  useEffect(() => {
    const fetchJobDetails = async () => {
      if (!jobId) return;

      setLoading(true);
      setError(null);

      try {
        const response = await JobsAPI.fetchJobDetails(jobId);

        // Extract job metadata
        const jobData: JobListItem = {
          id: response.job.id,
          status: response.job.status,
          createdAt: response.job.createdAt,
          completedAt: response.job.completedAt,
          totalRows: response.job.totalRows,
          processedRows: response.job.processedRows,
          template: response.job.template,
          excelFile: response.job.excelFile,
          mapping: response.job.mapping,
          documentCount: response.job.documentCount,
          successfulDocs: response.job.successfulDocs,
          errorCount: response.job.errorCount,
          successRate: response.job.successRate,
        };

        setJob(jobData);

        // Transform documents to expected format
        const docs: Document[] = response.job.documents.map((doc) => ({
          id: doc.id,
          fileName: doc.fileName,
          rowIndex: doc.rowIndex,
          fileSize: doc.fileSize,
          generatedAt: doc.generatedAt,
        }));

        setDocuments(docs);
      } catch (err) {
        logger.error('Failed to fetch job details', { error: err });
        setError('Failed to load job details');
      } finally {
        setLoading(false);
      }
    };

    fetchJobDetails();
  }, [jobId]);

  // Handle download all
  const handleDownloadAll = async () => {
    if (!jobId) return;

    setDownloading(true);
    try {
      await DocumentGenerationAPI.downloadAllDocuments(jobId);
    } catch (err) {
      logger.error('Download failed', { error: err });
      showError("Failed to download documents");
    } finally {
      setDownloading(false);
    }
  };

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
          <p className="text-muted-foreground">Loading job details...</p>
        </div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="text-center py-20">
          <AlertCircle className="h-12 w-12 mx-auto text-destructive mb-4" />
          <p className="text-destructive mb-4">{error || 'Job not found'}</p>
          <Button onClick={() => navigate('/documents')} variant="outline">
            Back to Documents
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      {/* Breadcrumb */}
      <div className="mb-6">
        <Link to="/documents">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Documents
          </Button>
        </Link>
      </div>

      {/* Job Summary Card */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <CardTitle className="text-2xl">Job Details</CardTitle>
              <CardDescription>
                Generation job created on {formatDate(job.createdAt)}
              </CardDescription>
            </div>
            <JobStatusBadge status={job.status} />
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Template Info */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileText className="h-5 w-5 text-primary" />
                <h3 className="font-semibold">Template</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                {job.template.name}
              </p>
            </div>

            {/* Excel File Info */}
            {job.excelFile && (
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <FileSpreadsheet className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold">Excel File</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  {job.excelFile.name}
                </p>
              </div>
            )}

            {/* Completion Date */}
            {job.completedAt && (
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Calendar className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold">Completed</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatDate(job.completedAt)}
                </p>
              </div>
            )}
          </div>

          {/* Statistics */}
          <div className="grid grid-cols-4 gap-4 mt-6">
            <div className="text-center p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Total Documents</p>
              <p className="text-2xl font-bold">{job.documentCount}</p>
            </div>
            <div className="text-center p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Successful</p>
              <p className="text-2xl font-bold text-green-600">{job.successfulDocs}</p>
            </div>
            <div className="text-center p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Errors</p>
              <p className="text-2xl font-bold text-red-600">{job.errorCount}</p>
            </div>
            <div className="text-center p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Success Rate</p>
              <p className="text-2xl font-bold">{job.successRate}%</p>
            </div>
          </div>

          {/* Download All Button */}
          <Button
            onClick={handleDownloadAll}
            disabled={downloading || job.documentCount === 0}
            className="w-full mt-6"
            size="lg"
          >
            <Download className="h-4 w-4 mr-2" />
            {downloading ? 'Downloading...' : 'Download All Documents (ZIP)'}
          </Button>
        </CardContent>
      </Card>

      {/* Error Alert */}
      {job.errorCount > 0 && (
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <p className="font-medium">
              {job.errorCount} {job.errorCount === 1 ? 'document' : 'documents'} failed to generate
            </p>
          </AlertDescription>
        </Alert>
      )}

      {/* Documents List */}
      <Card>
        <CardHeader>
          <CardTitle>Generated Documents ({documents.length})</CardTitle>
          <CardDescription>
            View and download individual documents
          </CardDescription>
        </CardHeader>
        <CardContent>
          {documents.length > 0 ? (
            <DocumentList jobId={jobId!} documents={documents} />
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No documents generated yet</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
