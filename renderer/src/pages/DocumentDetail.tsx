/**
 * Job Details Page
 *
 * Displays details of a specific generation job with its documents.
 * Following Clean Architecture patterns.
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
  Loader2,
  ArrowLeft,
  FileText,
  FileSpreadsheet,
  Calendar,
  Download,
  AlertCircle,
  Mail,
  History,
  MessageCircle,
} from 'lucide-react';
import { JobStatusBadge } from '@/components/documents/JobStatusBadge';
import { DocumentList } from '@/components/generation/DocumentList';
import { EmailSendDialog } from '@/components/email/EmailSendDialog';
import { EmailHistoryDialog } from '@/components/email/EmailHistoryDialog';
import { WhatsAppSendDialog } from '@/components/whatsapp/WhatsAppSendDialog';
import { JobsAPI } from '@shared/lib/api/jobs.api';
import { DocumentGenerationAPI } from '@shared/lib/api/document-generation.api';
import { ipc } from '@/lib/ipc';
import type { JobListItem } from '@shared/types';
import type { Document } from '@shared/lib/api/document-generation.api';
import { useNotification } from '@/hooks/use-notification';
import { loggers } from '@shared/utils/logger';

const logger = loggers.ui;

// ============================================================================
// Component
// ============================================================================

// Email status type
interface EmailStatus {
  emailsSent: number;
  emailsFailed: number;
  emailsPending: number;
  hasEmailColumn: boolean;
  emailColumnName?: string;
}

// WhatsApp status type
interface WhatsAppStatus {
  whatsappSent: number;
  whatsappFailed: number;
  whatsappPending: number;
  hasPhoneColumn: boolean;
  phoneColumnName?: string;
}

export default function JobDetailsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { jobId } = useParams<{ jobId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  // State
  const [job, setJob] = useState<JobListItem | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  // Email state
  const [emailStatus, setEmailStatus] = useState<EmailStatus | null>(null);
  const [showEmailDialog, setShowEmailDialog] = useState(false);
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [mappingConfig, setMappingConfig] = useState<Record<string, string>>({});

  // WhatsApp state
  const [whatsappStatus, setWhatsappStatus] = useState<WhatsAppStatus | null>(null);
  const [showWhatsAppDialog, setShowWhatsAppDialog] = useState(false);

  const { error: showError } = useNotification();

  // Fetch job details - extracted as callback for reuse
  const fetchJobDetails = useCallback(async () => {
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

      // Transform documents to expected format (including rowData for email and send status)
      const docs: Document[] = response.job.documents.map((doc) => ({
        id: doc.id,
        fileName: doc.fileName,
        rowIndex: doc.rowIndex,
        fileSize: doc.fileSize,
        generatedAt: doc.generatedAt,
        rowData: doc.rowData,
        emailSent: doc.emailSent,
        whatsappSent: doc.whatsappSent,
      }));

      setDocuments(docs);

      // Extract mapping config if available
      if (response.job.mapping?.mappingConfig) {
        try {
          const config = typeof response.job.mapping.mappingConfig === 'string'
            ? JSON.parse(response.job.mapping.mappingConfig)
            : response.job.mapping.mappingConfig;
          setMappingConfig(config);
        } catch {
          setMappingConfig({});
        }
      }
    } catch (err) {
      logger.error('Failed to fetch job details', { error: err });
      setError(t('documents.failedToLoadDetails'));
    } finally {
      setLoading(false);
    }
  }, [jobId, t]);

  // Fetch job details on mount
  useEffect(() => {
    fetchJobDetails();
  }, [fetchJobDetails]);

  // Fetch email status
  const fetchEmailStatus = useCallback(async () => {
    if (!jobId) return;

    try {
      const status = await ipc.emailSending.getJobEmailStatus<EmailStatus>(jobId);
      setEmailStatus(status);
    } catch (err) {
      logger.debug('Failed to fetch email status', { error: err });
    }
  }, [jobId]);

  // Fetch WhatsApp status
  const fetchWhatsAppStatus = useCallback(async () => {
    if (!jobId) return;

    try {
      const status = await ipc.whatsappSending.getJobStatus<WhatsAppStatus>(jobId);
      setWhatsappStatus(status);
    } catch (err) {
      logger.debug('Failed to fetch WhatsApp status', { error: err });
    }
  }, [jobId]);

  useEffect(() => {
    if (jobId && !loading) {
      fetchEmailStatus();
      fetchWhatsAppStatus();
    }
  }, [jobId, loading, fetchEmailStatus, fetchWhatsAppStatus]);

  // Auto-open email dialog if action=email query param is present
  useEffect(() => {
    if (!loading && job && searchParams.get('action') === 'email') {
      setShowEmailDialog(true);
      // Remove the action param from URL
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [loading, job, searchParams, setSearchParams]);

  // Handle download all
  const handleDownloadAll = async () => {
    if (!jobId) return;

    setDownloading(true);
    try {
      await DocumentGenerationAPI.downloadAllDocuments(jobId);
    } catch (err) {
      logger.error('Download failed', { error: err });
      showError(t('documents.failedToDownload'));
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
          <p className="text-muted-foreground">{t('documents.loadingDetails')}</p>
        </div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="text-center py-20">
          <AlertCircle className="h-12 w-12 mx-auto text-destructive mb-4" />
          <p className="text-destructive mb-4">{error || t('documents.jobNotFound')}</p>
          <Button onClick={() => navigate('/documents')} variant="outline">
            {t('documents.backToDocuments')}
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
            <ArrowLeft className="h-4 w-4 me-2" />
            {t('documents.backToDocuments')}
          </Button>
        </Link>
      </div>

      {/* Job Summary Card */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <CardTitle className="text-2xl">{t('documents.jobDetails')}</CardTitle>
              <CardDescription>
                {t('documents.jobCreatedOn', { date: formatDate(job.createdAt) })}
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
                <h3 className="font-semibold">{t('documents.template')}</h3>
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
                  <h3 className="font-semibold">{t('documents.excelFile')}</h3>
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
                  <h3 className="font-semibold">{t('documents.completed')}</h3>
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
              <p className="text-sm text-muted-foreground mb-1">{t('documents.totalDocs')}</p>
              <p className="text-2xl font-bold">{job.documentCount}</p>
            </div>
            <div className="text-center p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">{t('documents.successful')}</p>
              <p className="text-2xl font-bold text-green-600">{job.successfulDocs}</p>
            </div>
            <div className="text-center p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">{t('documents.errors')}</p>
              <p className="text-2xl font-bold text-red-600">{job.errorCount}</p>
            </div>
            <div className="text-center p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">{t('documents.successRate')}</p>
              <p className="text-2xl font-bold">{job.successRate}%</p>
            </div>
          </div>

          {/* Email Status */}
          {emailStatus && (emailStatus.emailsSent > 0 || emailStatus.emailsFailed > 0) && (
            <div className="mt-6 p-4 bg-muted rounded-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Mail className="h-5 w-5 text-primary" />
                  <div>
                    <p className="font-medium">{t('documents.emailStatus')}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {emailStatus.emailsSent > 0 && (
                        <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                          {t('documents.xSent', { count: emailStatus.emailsSent })}
                        </Badge>
                      )}
                      {emailStatus.emailsFailed > 0 && (
                        <Badge variant="secondary" className="bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">
                          {t('documents.xFailed', { count: emailStatus.emailsFailed })}
                        </Badge>
                      )}
                      {emailStatus.emailsPending > 0 && (
                        <Badge variant="secondary">
                          {t('documents.xPending', { count: emailStatus.emailsPending })}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => setShowHistoryDialog(true)}>
                  <History className="h-4 w-4 me-2" />
                  {t('documents.viewHistory')}
                </Button>
              </div>
            </div>
          )}

          {/* WhatsApp Status */}
          {whatsappStatus && (whatsappStatus.whatsappSent > 0 || whatsappStatus.whatsappFailed > 0) && (
            <div className="mt-6 p-4 bg-muted rounded-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <MessageCircle className="h-5 w-5 text-green-600" />
                  <div>
                    <p className="font-medium">{t('documents.whatsappStatus')}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {whatsappStatus.whatsappSent > 0 && (
                        <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                          {t('documents.xSent', { count: whatsappStatus.whatsappSent })}
                        </Badge>
                      )}
                      {whatsappStatus.whatsappFailed > 0 && (
                        <Badge variant="secondary" className="bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">
                          {t('documents.xFailed', { count: whatsappStatus.whatsappFailed })}
                        </Badge>
                      )}
                      {whatsappStatus.whatsappPending > 0 && (
                        <Badge variant="secondary">
                          {t('documents.xPending', { count: whatsappStatus.whatsappPending })}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3 mt-6">
            <Button
              onClick={handleDownloadAll}
              disabled={downloading || job.documentCount === 0}
              className="flex-1"
              size="lg"
            >
              <Download className="h-4 w-4 me-2" />
              {downloading ? t('documents.downloading') : t('documents.downloadAllZip')}
            </Button>
            <Button
              onClick={() => setShowEmailDialog(true)}
              disabled={job.documentCount === 0}
              variant="outline"
              className="flex-1"
              size="lg"
            >
              <Mail className="h-4 w-4 me-2" />
              {emailStatus && emailStatus.emailsSent > 0 ? t('documents.resendEmails') : t('documents.emailDocuments')}
            </Button>
            {whatsappStatus?.hasPhoneColumn && (
              <Button
                onClick={() => setShowWhatsAppDialog(true)}
                disabled={job.documentCount === 0}
                variant="outline"
                className="flex-1"
                size="lg"
              >
                <MessageCircle className="h-4 w-4 me-2" />
                {whatsappStatus.whatsappSent > 0 ? t('documents.resendWhatsapp') : t('documents.whatsappDocuments')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Error Alert */}
      {job.errorCount > 0 && (
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <p className="font-medium">
              {t('documents.documentsFailed', { count: job.errorCount })}
            </p>
          </AlertDescription>
        </Alert>
      )}

      {/* Documents List */}
      <Card>
        <CardHeader>
          <CardTitle>{t('documents.generatedDocsCount', { count: documents.length })}</CardTitle>
          <CardDescription>
            {t('documents.viewDownloadDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {documents.length > 0 ? (
            <DocumentList
              jobId={jobId!}
              documents={documents}
              mapping={mappingConfig}
              emailColumn={emailStatus?.emailColumnName}
              phoneColumn={whatsappStatus?.phoneColumnName}
              onSendComplete={fetchJobDetails}
            />
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>{t('documents.noDocsYet')}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email Send Dialog */}
      <EmailSendDialog
        open={showEmailDialog}
        onOpenChange={(open) => {
          setShowEmailDialog(open);
          if (!open) {
            // Refresh email status after dialog closes
            fetchEmailStatus();
          }
        }}
        jobId={jobId!}
        mapping={mappingConfig}
        documentCount={documents.length}
        preselectedEmailColumn={emailStatus?.emailColumnName}
        previouslySent={emailStatus?.emailsSent}
        previouslyFailed={emailStatus?.emailsFailed}
        sampleRowData={documents[0]?.rowData}
      />

      {/* Email History Dialog */}
      <EmailHistoryDialog
        open={showHistoryDialog}
        onOpenChange={setShowHistoryDialog}
        jobId={jobId!}
      />

      {/* WhatsApp Send Dialog */}
      <WhatsAppSendDialog
        open={showWhatsAppDialog}
        onOpenChange={(open) => {
          setShowWhatsAppDialog(open);
          if (!open) {
            // Refresh WhatsApp status after dialog closes
            fetchWhatsAppStatus();
          }
        }}
        jobId={jobId!}
        mapping={mappingConfig}
        documentCount={documents.length}
        preselectedPhoneColumn={whatsappStatus?.phoneColumnName}
        previouslySent={whatsappStatus?.whatsappSent}
        previouslyFailed={whatsappStatus?.whatsappFailed}
        sampleRowData={documents[0]?.rowData}
      />
    </div>
  );
}
