/**
 * WhatsApp Send Dialog
 *
 * Dialog for sending generated documents via WhatsApp.
 * Allows selecting phone column, composing message with placeholders,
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  MessageCircle,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Paperclip,
  Settings,
  Phone,
  Clock,
} from 'lucide-react';
import { ipc } from '@/lib/ipc';
import { useNotification } from '@/hooks/use-notification';
import { Link } from 'react-router-dom';

// ============================================================================
// Types
// ============================================================================

export interface WhatsAppSendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  mapping: Record<string, string>; // placeholder -> column name
  documentCount: number;
  preselectedPhoneColumn?: string; // Pre-selected phone column from mapping
  previouslySent?: number; // Number of messages previously sent (for re-send warning)
  previouslyFailed?: number; // Number of messages previously failed
  sampleRowData?: Record<string, unknown>; // Sample data for message preview
}

interface WhatsAppStatus {
  isConnected: boolean;
  phoneNumber: string | null;
  qrCode: string | null;
  isInitializing: boolean;
}

interface SendWhatsAppResult {
  total: number;
  sent: number;
  failed: number;
  errors: Array<{ rowIndex: number; phone: string; error: string }>;
}

interface WhatsAppProgressData {
  jobId: string;
  current: number;
  total: number;
  whatsappSent: number;
  whatsappFailed: number;
}

interface WhatsAppCompleteData {
  jobId: string;
  total: number;
  whatsappSent: number;
  whatsappFailed: number;
  errors: Array<{ rowIndex: number; phone: string; error: string }>;
}

type SendStatus = 'idle' | 'sending' | 'complete' | 'error';

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Apply placeholders to message text for preview
 */
function applyPlaceholders(
  template: string,
  data: Record<string, unknown>
): string {
  let result = template;
  for (const [key, value] of Object.entries(data)) {
    const placeholder = new RegExp(`\\{${key}\\}`, 'g');
    result = result.replace(placeholder, String(value ?? ''));
  }
  return result;
}

// ============================================================================
// Component
// ============================================================================

export function WhatsAppSendDialog({
  open,
  onOpenChange,
  jobId,
  mapping,
  documentCount,
  preselectedPhoneColumn,
  previouslySent = 0,
  previouslyFailed = 0,
  sampleRowData = {},
}: WhatsAppSendDialogProps) {
  // Check if this is a re-send
  const isResend = previouslySent > 0 || previouslyFailed > 0;
  // Use the pre-configured phone column from mapping step
  const phoneColumn = preselectedPhoneColumn;
  const placeholders = Object.keys(mapping);

  // Form state
  const [message, setMessage] = useState('');
  const [attachDocument, setAttachDocument] = useState(true);

  // WhatsApp connection check
  const [whatsappConnected, setWhatsappConnected] = useState<boolean | null>(null);
  const [connectedPhone, setConnectedPhone] = useState<string | null>(null);
  const [checkingConnection, setCheckingConnection] = useState(true);

  // Sending state
  const [status, setStatus] = useState<SendStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [currentMessage, setCurrentMessage] = useState(0);
  const [result, setResult] = useState<SendWhatsAppResult | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const { t } = useTranslation();
  const { success, error: showError } = useNotification();

  // Check WhatsApp connection on open
  useEffect(() => {
    if (open) {
      checkWhatsAppConnection();
    }
  }, [open]);

  // Subscribe to WhatsApp progress events
  useEffect(() => {
    if (!open) return;

    const unsubscribeProgress = ipc.events.onWhatsAppProgress((data: WhatsAppProgressData) => {
      if (data.jobId === jobId) {
        setCurrentMessage(data.current);
        setProgress(Math.round((data.current / data.total) * 100));
      }
    });

    const unsubscribeComplete = ipc.events.onWhatsAppComplete((data: WhatsAppCompleteData) => {
      if (data.jobId === jobId) {
        setStatus('complete');
        setResult({
          total: data.total,
          sent: data.whatsappSent,
          failed: data.whatsappFailed,
          errors: data.errors,
        });
      }
    });

    return () => {
      unsubscribeProgress();
      unsubscribeComplete();
    };
  }, [open, jobId]);

  const checkWhatsAppConnection = async () => {
    setCheckingConnection(true);
    try {
      const data = await ipc.whatsapp.getStatus<WhatsAppStatus>();
      setWhatsappConnected(data.isConnected);
      setConnectedPhone(data.phoneNumber);
    } catch {
      setWhatsappConnected(false);
    } finally {
      setCheckingConnection(false);
    }
  };

  const insertPlaceholder = useCallback((placeholder: string) => {
    const placeholderText = `{${placeholder}}`;
    setMessage((prev) => prev + placeholderText);
  }, []);

  const handleSend = async () => {
    // Validate
    if (!phoneColumn) {
      showError(t('whatsapp.phoneColumnRequired'));
      return;
    }
    if (!message.trim()) {
      showError(t('whatsapp.messageRequired'));
      return;
    }

    setStatus('sending');
    setProgress(0);
    setCurrentMessage(0);
    setErrorMessage('');

    try {
      const sendResult = await ipc.whatsappSending.sendForJob<SendWhatsAppResult>({
        jobId,
        phoneColumnName: phoneColumn,
        message,
        attachDocument,
      });

      setStatus('complete');
      setResult(sendResult);

      if (sendResult.sent > 0) {
        success(t('whatsapp.sendingCount', { current: sendResult.sent, total: sendResult.total }));
      }
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : t('whatsapp.failedToSend'));
      showError(err instanceof Error ? err.message : t('whatsapp.failedToSend'));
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

  // Generate message preview
  const messagePreview = sampleRowData && Object.keys(sampleRowData).length > 0
    ? applyPlaceholders(message, sampleRowData)
    : message;

  // Render WhatsApp not connected warning
  if (!checkingConnection && !whatsappConnected) {
    return (
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-yellow-500" />
              {t('whatsapp.notConnected')}
            </DialogTitle>
            <DialogDescription>
              {t('whatsapp.notConnectedDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {t('whatsapp.goToSettingsDesc')}
            </p>
            <div className="flex gap-3">
              <Button variant="outline" onClick={handleClose}>
                {t('common.cancel')}
              </Button>
              <Button asChild>
                <Link to="/settings?tab=whatsapp" onClick={() => onOpenChange(false)}>
                  <Settings className="h-4 w-4 me-2" />
                  {t('whatsapp.goToSettings')}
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
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            {t('whatsapp.sendViaWhatsapp')}
          </DialogTitle>
          <DialogDescription>
            {t('whatsapp.sendDescription')}
            {connectedPhone && (
              <span className="block mt-1 text-green-600">
                {t('settings.connectedAs', { phone: connectedPhone })}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
        {checkingConnection ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t('whatsapp.checkingConnection')}</p>
          </div>
        ) : status === 'idle' ? (
          <div className="space-y-5">
            {/* Re-send Warning */}
            {isResend && (
              <Alert className="border-yellow-500 bg-yellow-50 dark:bg-yellow-950">
                <AlertCircle className="h-4 w-4 text-yellow-600" />
                <AlertDescription className="text-yellow-800 dark:text-yellow-200">
                  <p className="font-medium">{t('whatsapp.previousMessagesDetected')}</p>
                  <p className="text-sm mt-1">
                    {previouslySent > 0 && t('whatsapp.previousSent', { count: previouslySent }) + ' '}
                    {previouslyFailed > 0 && t('whatsapp.previousFailed', { count: previouslyFailed }) + ' '}
                    {t('whatsapp.resendWarning', { count: documentCount })}
                  </p>
                </AlertDescription>
              </Alert>
            )}

            {/* Phone Column Info */}
            <div className="flex items-center gap-3 p-4 bg-accent/50 rounded-lg border border-accent">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-accent">
                <Phone className="h-5 w-5 text-accent-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">{t('whatsapp.sendingToPhone')}</p>
                <p className="text-sm text-muted-foreground">{phoneColumn}</p>
              </div>
            </div>

            {/* Message */}
            <div className="space-y-3">
              <Label htmlFor="message" className="text-base font-medium">
                {t('whatsapp.messageContent')} *
              </Label>
              <Textarea
                id="message"
                placeholder={t('whatsapp.messagePlaceholder')}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="min-h-[140px] text-sm"
              />

              {/* Placeholders - Show all in scrollable container */}
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{t('whatsapp.insertPlaceholder')}</p>
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto p-2 bg-muted/30 rounded-md">
                  {placeholders.map((p) => (
                    <Badge
                      key={p}
                      variant="outline"
                      className="cursor-pointer hover:bg-accent hover:text-accent-foreground transition-colors text-xs"
                      onClick={() => insertPlaceholder(p)}
                    >
                      {'{' + p + '}'}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            {/* Message Preview */}
            {message && sampleRowData && Object.keys(sampleRowData).length > 0 && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">{t('whatsapp.previewFirstRow')}</Label>
                <div className="p-3 bg-muted/50 rounded-lg text-sm whitespace-pre-wrap">
                  {messagePreview}
                </div>
              </div>
            )}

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
                {t('whatsapp.attachDocumentToMessage')}
              </Label>
            </div>

            {/* Rate Limit Notice */}
            <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-lg">
              <Clock className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium">{t('whatsapp.estimatedTime', { minutes: Math.ceil(documentCount * 2 / 60) })}</p>
                <p className="text-xs text-muted-foreground">
                  {t('whatsapp.rateLimitNote')}
                </p>
              </div>
            </div>

            {/* Send Button */}
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={handleClose} className="flex-1">
                {t('common.cancel')}
              </Button>
              <Button
                onClick={handleSend}
                className="flex-1"
                disabled={!phoneColumn || !message}
              >
                <Send className="h-4 w-4 me-2" />
                {isResend ? t('whatsapp.resendToRecipients', { count: documentCount }) : t('whatsapp.sendToRecipients', { count: documentCount })}
              </Button>
            </div>
          </div>
        ) : status === 'sending' ? (
          <div className="space-y-6 py-8">
            {/* Animated sending icon */}
            <div className="flex items-center justify-center">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-accent0/20 animate-ping" />
                <div className="relative flex items-center justify-center w-16 h-16 rounded-full bg-accent0/10">
                  <MessageCircle className="h-8 w-8 text-accent0 animate-pulse" />
                </div>
              </div>
            </div>

            {/* Progress info */}
            <div className="text-center space-y-2">
              <p className="text-xl font-semibold">{t('whatsapp.sendingMessages')}</p>
              <p className="text-3xl font-bold text-accent0">
                {currentMessage} <span className="text-muted-foreground text-lg font-normal">/ {documentCount}</span>
              </p>
            </div>

            {/* Progress bar */}
            <div className="space-y-2">
              <Progress value={progress} className="h-3" />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{t('whatsapp.percentComplete', { percent: progress })}</span>
                <span>{t('whatsapp.minutesRemaining', { minutes: Math.ceil((documentCount - currentMessage) * 2 / 60) })}</span>
              </div>
            </div>

            {/* Notice */}
            <p className="text-xs text-center text-muted-foreground bg-muted/50 p-3 rounded-lg">
              {t('whatsapp.keepWindowOpen')}
            </p>
          </div>
        ) : status === 'complete' && result ? (
          <div className="space-y-6 py-6">
            {/* Success/Partial Result Icon */}
            <div className="flex items-center justify-center">
              {result.failed === 0 ? (
                <div className="flex items-center justify-center w-20 h-20 rounded-full bg-success/10">
                  <CheckCircle2 className="h-12 w-12 text-success" />
                </div>
              ) : result.sent === 0 ? (
                <div className="flex items-center justify-center w-20 h-20 rounded-full bg-destructive/10">
                  <XCircle className="h-12 w-12 text-destructive" />
                </div>
              ) : (
                <div className="flex items-center justify-center w-20 h-20 rounded-full bg-warning/10">
                  <AlertCircle className="h-12 w-12 text-warning" />
                </div>
              )}
            </div>

            {/* Result Title */}
            <div className="text-center">
              <p className="text-xl font-semibold">
                {result.failed === 0
                  ? t('whatsapp.allMessagesSent')
                  : result.sent === 0
                  ? t('whatsapp.failedToSend')
                  : t('whatsapp.completedWithErrors')}
              </p>
              {result.failed === 0 && (
                <p className="text-sm text-muted-foreground mt-1">
                  {t('whatsapp.documentsDelivered')}
                </p>
              )}
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3">
              <div className="text-center p-4 bg-muted/50 rounded-xl border">
                <p className="text-3xl font-bold">{result.total}</p>
                <p className="text-xs text-muted-foreground mt-1">{t('whatsapp.total')}</p>
              </div>
              <div className="text-center p-4 bg-success/5 rounded-xl border border-success/20">
                <p className="text-3xl font-bold text-success">{result.sent}</p>
                <p className="text-xs text-muted-foreground mt-1">{t('whatsapp.sent')}</p>
              </div>
              <div className="text-center p-4 bg-destructive/5 rounded-xl border border-destructive/20">
                <p className="text-3xl font-bold text-destructive">{result.failed}</p>
                <p className="text-xs text-muted-foreground mt-1">{t('whatsapp.failed')}</p>
              </div>
            </div>

            {/* Error Details */}
            {result.errors.length > 0 && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <p className="font-medium mb-2">{t('whatsapp.failedMessages')}</p>
                  <ul className="text-xs space-y-1 max-h-32 overflow-y-auto">
                    {result.errors.slice(0, 10).map((err, idx) => (
                      <li key={idx}>
                        {t('whatsapp.rowError', { row: err.rowIndex, phone: err.phone, error: err.error })}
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
              <p className="text-lg font-medium">{t('whatsapp.failedToSend')}</p>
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
