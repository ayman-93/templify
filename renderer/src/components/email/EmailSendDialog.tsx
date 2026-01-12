/**
 * Email Send Dialog
 *
 * Dialog for sending generated documents via email.
 * Allows selecting email column, composing subject/body with placeholders,
 * and shows progress during sending.
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { EmailEditor } from './EmailEditor';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Mail,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Paperclip,
  Settings,
} from 'lucide-react';
import { ipc } from '@/lib/ipc';
import { useNotification } from '@/hooks/use-notification';
import { Link } from 'react-router-dom';

// ============================================================================
// Types
// ============================================================================

export interface EmailSendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  mapping: Record<string, string>; // placeholder -> column name
  documentCount: number;
  preselectedEmailColumn?: string; // Pre-selected email column from mapping
  previouslySent?: number; // Number of emails previously sent (for re-send warning)
  previouslyFailed?: number; // Number of emails previously failed
  sampleRowData?: Record<string, unknown>; // Sample data for email preview
}

interface SmtpCheckResponse {
  smtpSettings: { id: string } | null;
  configured: boolean;
}

interface SendEmailsResult {
  total: number;
  sent: number;
  failed: number;
  errors: Array<{ rowIndex: number; email: string; error: string }>;
}

interface EmailProgressData {
  jobId: string;
  current: number;
  total: number;
  emailsSent: number;
  emailsFailed: number;
}

interface EmailCompleteData {
  jobId: string;
  total: number;
  emailsSent: number;
  emailsFailed: number;
  errors: Array<{ rowIndex: number; email: string; error: string }>;
}

type SendStatus = 'idle' | 'sending' | 'complete' | 'error';

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Detect columns that might contain email addresses
 */
function detectEmailColumns(columns: string[]): string[] {
  const emailPatterns = [
    /^e[-_]?mail$/i,
    /^email[-_]?address$/i,
    /^e[-_]?mail[-_]?address$/i,
    /^correo$/i, // Spanish
    /^courriel$/i, // French
  ];

  return columns.filter((col) =>
    emailPatterns.some((pattern) => pattern.test(col)) ||
    col.toLowerCase().includes('email')
  );
}

// ============================================================================
// Component
// ============================================================================

export function EmailSendDialog({
  open,
  onOpenChange,
  jobId,
  mapping,
  documentCount,
  preselectedEmailColumn,
  previouslySent = 0,
  previouslyFailed = 0,
  sampleRowData = {},
}: EmailSendDialogProps) {
  // Check if this is a re-send (emails were previously sent)
  const isResend = previouslySent > 0 || previouslyFailed > 0;
  // Get unique Excel column names from mapping
  const excelColumns = [...new Set(Object.values(mapping))];
  const placeholders = Object.keys(mapping);
  const detectedEmailColumns = detectEmailColumns(excelColumns);

  // Include preselected column in the list if it's not already there
  const allEmailColumns = preselectedEmailColumn && !excelColumns.includes(preselectedEmailColumn)
    ? [...excelColumns, preselectedEmailColumn]
    : excelColumns;

  // Form state
  const [emailColumn, setEmailColumn] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachDocument, setAttachDocument] = useState(true);

  // SMTP check
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [checkingSmtp, setCheckingSmtp] = useState(true);

  // Sending state
  const [status, setStatus] = useState<SendStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [currentEmail, setCurrentEmail] = useState(0);
  const [result, setResult] = useState<SendEmailsResult | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const { t } = useTranslation();
  const { success, error: showError } = useNotification();

  // Auto-select email column: prioritize preselected, then detected
  useEffect(() => {
    if (!emailColumn) {
      if (preselectedEmailColumn) {
        setEmailColumn(preselectedEmailColumn);
      } else if (detectedEmailColumns.length > 0) {
        setEmailColumn(detectedEmailColumns[0]);
      }
    }
  }, [detectedEmailColumns, emailColumn, preselectedEmailColumn]);

  // Check SMTP configuration on open
  useEffect(() => {
    if (open) {
      checkSmtpConfig();
    }
  }, [open]);

  // Subscribe to email progress events
  useEffect(() => {
    if (!open) return;

    const unsubscribeProgress = ipc.events.onEmailProgress((data: EmailProgressData) => {
      if (data.jobId === jobId) {
        setCurrentEmail(data.current);
        setProgress(Math.round((data.current / data.total) * 100));
      }
    });

    const unsubscribeComplete = ipc.events.onEmailComplete((data: EmailCompleteData) => {
      if (data.jobId === jobId) {
        setStatus('complete');
        setResult({
          total: data.total,
          sent: data.emailsSent,
          failed: data.emailsFailed,
          errors: data.errors,
        });
      }
    });

    return () => {
      unsubscribeProgress();
      unsubscribeComplete();
    };
  }, [open, jobId]);

  const checkSmtpConfig = async () => {
    setCheckingSmtp(true);
    try {
      const data = await ipc.smtp.get<SmtpCheckResponse>();
      setSmtpConfigured(data.configured);
    } catch {
      setSmtpConfigured(false);
    } finally {
      setCheckingSmtp(false);
    }
  };

  const insertPlaceholder = useCallback((placeholder: string, target: 'subject' | 'body') => {
    const placeholderText = `{${placeholder}}`;
    if (target === 'subject') {
      setSubject((prev) => prev + placeholderText);
    } else {
      setBody((prev) => prev + placeholderText);
    }
  }, []);

  const handleSend = async () => {
    // Validate
    if (!emailColumn) {
      showError(t('email.emailColumnRequired'));
      return;
    }
    if (!subject.trim()) {
      showError(t('email.subjectRequired'));
      return;
    }
    if (!body.trim()) {
      showError(t('email.messageRequired'));
      return;
    }

    setStatus('sending');
    setProgress(0);
    setCurrentEmail(0);
    setErrorMessage('');

    try {
      const sendResult = await ipc.emailSending.sendForJob<SendEmailsResult>({
        jobId,
        emailColumnName: emailColumn,
        subject,
        body,
        attachDocument,
      });

      setStatus('complete');
      setResult(sendResult);

      if (sendResult.sent > 0) {
        success(t('email.sendingCount', { current: sendResult.sent, total: sendResult.total }));
      }
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : t('email.failedToSend'));
      showError(err instanceof Error ? err.message : t('email.failedToSend'));
    }
  };

  const handleClose = () => {
    if (status === 'sending') return; // Prevent closing while sending
    onOpenChange(false);
    // Reset state after close
    setTimeout(() => {
      setStatus('idle');
      setProgress(0);
      setResult(null);
      setErrorMessage('');
    }, 200);
  };

  // Render SMTP not configured warning
  if (!checkingSmtp && !smtpConfigured) {
    return (
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-yellow-500" />
              {t('email.smtpNotConfigured')}
            </DialogTitle>
            <DialogDescription>
              {t('email.smtpNotConfiguredDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {t('email.goToSettingsDesc')}
            </p>
            <div className="flex gap-3">
              <Button variant="outline" onClick={handleClose}>
                {t('common.cancel')}
              </Button>
              <Button asChild>
                <Link to="/settings" onClick={() => onOpenChange(false)}>
                  <Settings className="h-4 w-4 me-2" />
                  {t('email.goToSettings')}
                </Link>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            {t('email.sendViaEmail')}
          </DialogTitle>
          <DialogDescription>
            {t('email.sendDescription')}
          </DialogDescription>
        </DialogHeader>

        {checkingSmtp ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t('email.checkingConfig')}</p>
          </div>
        ) : status === 'idle' ? (
          <div className="space-y-6">
            {/* Re-send Warning */}
            {isResend && (
              <Alert className="border-yellow-500 bg-yellow-50 dark:bg-yellow-950">
                <AlertCircle className="h-4 w-4 text-yellow-600" />
                <AlertDescription className="text-yellow-800 dark:text-yellow-200">
                  <p className="font-medium">{t('email.previousEmailsDetected')}</p>
                  <p className="text-sm mt-1">
                    {previouslySent > 0 && t('email.previousSent', { count: previouslySent }) + ' '}
                    {previouslyFailed > 0 && t('email.previousFailed', { count: previouslyFailed }) + ' '}
                    {t('email.resendWarning', { count: documentCount })}
                  </p>
                </AlertDescription>
              </Alert>
            )}

            {/* Email Column Selection */}
            <div className="space-y-2">
              <Label htmlFor="emailColumn">{t('email.emailColumn')} *</Label>
              <Select value={emailColumn} onValueChange={setEmailColumn}>
                <SelectTrigger id="emailColumn">
                  <SelectValue placeholder={t('email.selectEmailColumn')} />
                </SelectTrigger>
                <SelectContent>
                  {allEmailColumns.map((col) => (
                    <SelectItem key={col} value={col}>
                      {col}
                      {col === preselectedEmailColumn && (
                        <Badge variant="default" className="ms-2 text-xs">
                          {t('common.configured')}
                        </Badge>
                      )}
                      {col !== preselectedEmailColumn && detectedEmailColumns.includes(col) && (
                        <Badge variant="secondary" className="ms-2 text-xs">
                          {t('common.detected')}
                        </Badge>
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {preselectedEmailColumn
                  ? t('email.configuredInMapping')
                  : t('email.selectEmailColumnHelp')}
              </p>
            </div>

            {/* Subject */}
            <div className="space-y-2">
              <Label htmlFor="subject">{t('email.subject')} *</Label>
              <Input
                id="subject"
                placeholder={t('email.subjectPlaceholder')}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
              <div className="flex flex-wrap gap-1">
                <span className="text-xs text-muted-foreground me-2">{t('email.insertPlaceholder')}</span>
                {placeholders.slice(0, 5).map((p) => (
                  <Badge
                    key={p}
                    variant="outline"
                    className="cursor-pointer hover:bg-accent text-xs"
                    onClick={() => insertPlaceholder(p, 'subject')}
                  >
                    {'{' + p + '}'}
                  </Badge>
                ))}
                {placeholders.length > 5 && (
                  <span className="text-xs text-muted-foreground">
                    {t('common.plusMore', { count: placeholders.length - 5 })}
                  </span>
                )}
              </div>
            </div>

            {/* Body with Rich Editor */}
            <div className="space-y-2">
              <Label>{t('email.message')} *</Label>
              <EmailEditor
                value={body}
                onChange={setBody}
                placeholder={t('email.messagePlaceholder')}
                placeholders={placeholders}
                sampleData={sampleRowData}
                minRows={6}
              />
              <p className="text-xs text-muted-foreground">
                {t('email.formatHint')}
              </p>
            </div>

            {/* Attach Document Option */}
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="attachDocument"
                checked={attachDocument}
                onChange={(e) => setAttachDocument(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <Label htmlFor="attachDocument" className="flex items-center gap-2">
                <Paperclip className="h-4 w-4" />
                {t('email.attachDocumentToEmail')}
              </Label>
            </div>

            {/* Send Button */}
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={handleClose} className="flex-1">
                {t('common.cancel')}
              </Button>
              <Button
                onClick={handleSend}
                className="flex-1"
                disabled={!emailColumn || !subject || !body}
              >
                <Send className="h-4 w-4 me-2" />
                {isResend ? t('email.resendToRecipients', { count: documentCount }) : t('email.sendToRecipients', { count: documentCount })}
              </Button>
            </div>
          </div>
        ) : status === 'sending' ? (
          <div className="space-y-6 py-4">
            <div className="flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
            <div className="text-center">
              <p className="text-lg font-medium">{t('email.sendingEmails')}</p>
              <p className="text-sm text-muted-foreground mt-1">
                {t('email.sendingCount', { current: currentEmail, total: documentCount })}
              </p>
            </div>
            <Progress value={progress} className="h-2" />
            <p className="text-xs text-center text-muted-foreground">
              {t('email.keepDialogOpen')}
            </p>
          </div>
        ) : status === 'complete' && result ? (
          <div className="space-y-6 py-4">
            {/* Success/Partial Result */}
            <div className="flex items-center justify-center">
              {result.failed === 0 ? (
                <CheckCircle2 className="h-12 w-12 text-green-500" />
              ) : result.sent === 0 ? (
                <XCircle className="h-12 w-12 text-red-500" />
              ) : (
                <AlertCircle className="h-12 w-12 text-yellow-500" />
              )}
            </div>

            <div className="text-center">
              <p className="text-lg font-medium">
                {result.failed === 0
                  ? t('email.allEmailsSent')
                  : result.sent === 0
                  ? t('email.failedToSend')
                  : t('email.partiallyCompleted')}
              </p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center p-3 bg-muted rounded-lg">
                <p className="text-2xl font-bold text-primary">{result.total}</p>
                <p className="text-xs text-muted-foreground">{t('email.total')}</p>
              </div>
              <div className="text-center p-3 bg-muted rounded-lg">
                <p className="text-2xl font-bold text-green-600">{result.sent}</p>
                <p className="text-xs text-muted-foreground">{t('email.sent')}</p>
              </div>
              <div className="text-center p-3 bg-muted rounded-lg">
                <p className="text-2xl font-bold text-red-600">{result.failed}</p>
                <p className="text-xs text-muted-foreground">{t('common.failed')}</p>
              </div>
            </div>

            {/* Error Details */}
            {result.errors.length > 0 && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <p className="font-medium mb-2">{t('email.failedEmails')}</p>
                  <ul className="text-xs space-y-1 max-h-32 overflow-y-auto">
                    {result.errors.slice(0, 10).map((err, idx) => (
                      <li key={idx}>
                        {t('email.row')} {err.rowIndex}: {err.email} - {err.error}
                      </li>
                    ))}
                    {result.errors.length > 10 && (
                      <li className="text-muted-foreground">
                        {t('common.plusMore', { count: result.errors.length - 10 })}
                      </li>
                    )}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <Button onClick={handleClose} className="w-full">
              {t('common.close')}
            </Button>
          </div>
        ) : status === 'error' ? (
          <div className="space-y-6 py-4">
            <div className="flex items-center justify-center">
              <XCircle className="h-12 w-12 text-red-500" />
            </div>
            <div className="text-center">
              <p className="text-lg font-medium">{t('email.failedToSend')}</p>
              <p className="text-sm text-muted-foreground mt-2">{errorMessage}</p>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={handleClose} className="flex-1">
                {t('common.close')}
              </Button>
              <Button onClick={() => setStatus('idle')} className="flex-1">
                {t('common.tryAgain')}
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
