/**
 * Single Email Dialog
 *
 * Lightweight dialog for sending an email for a single document.
 * Pre-populates email address from document rowData if available.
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

export interface SingleEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  documentName: string;
  rowData: Record<string, unknown>;
  mapping: Record<string, string>;
  preselectedEmailColumn?: string;
}

interface SmtpCheckResponse {
  smtpSettings: { id: string } | null;
  configured: boolean;
}

interface SendSingleResult {
  success: boolean;
  message: string;
}

type SendStatus = 'idle' | 'sending' | 'success' | 'error';

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Detect email address from row data
 */
function detectEmailFromRowData(
  rowData: Record<string, unknown>,
  emailColumn?: string
): string {
  // First try the specified email column
  if (emailColumn && rowData[emailColumn]) {
    return String(rowData[emailColumn]);
  }

  // Otherwise look for common email column names
  const emailPatterns = [
    /^e[-_]?mail$/i,
    /^email[-_]?address$/i,
    /^e[-_]?mail[-_]?address$/i,
  ];

  for (const [key, value] of Object.entries(rowData)) {
    if (emailPatterns.some((p) => p.test(key)) || key.toLowerCase().includes('email')) {
      if (value && typeof value === 'string' && value.includes('@')) {
        return value;
      }
    }
  }

  return '';
}

// ============================================================================
// Component
// ============================================================================

export function SingleEmailDialog({
  open,
  onOpenChange,
  documentId,
  documentName,
  rowData,
  mapping,
  preselectedEmailColumn,
}: SingleEmailDialogProps) {
  const { t } = useTranslation();
  const placeholders = Object.keys(mapping);

  // Form state
  const [emailAddress, setEmailAddress] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachDocument, setAttachDocument] = useState(true);

  // SMTP check
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [checkingSmtp, setCheckingSmtp] = useState(true);

  // Sending state
  const [status, setStatus] = useState<SendStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const { success, error: showError } = useNotification();

  // Auto-populate email address from row data
  useEffect(() => {
    if (open && !emailAddress) {
      const detectedEmail = detectEmailFromRowData(rowData, preselectedEmailColumn);
      if (detectedEmail) {
        setEmailAddress(detectedEmail);
      }
    }
  }, [open, rowData, preselectedEmailColumn, emailAddress]);

  // Check SMTP configuration on open
  useEffect(() => {
    if (open) {
      checkSmtpConfig();
    }
  }, [open]);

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
    if (!emailAddress.trim()) {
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
    setErrorMessage('');

    try {
      await ipc.emailSending.sendSingle<SendSingleResult>({
        documentId,
        emailAddress: emailAddress.trim(),
        subject,
        body,
        attachDocument,
      });

      setStatus('success');
      success(t('email.emailSentSuccess'));
    } catch (err) {
      setStatus('error');
      const msg = err instanceof Error ? err.message : t('email.failedToSend');
      setErrorMessage(msg);
      showError(msg);
    }
  };

  const handleClose = () => {
    if (status === 'sending') return;
    onOpenChange(false);
    // Reset all form state after close
    setTimeout(() => {
      setStatus('idle');
      setErrorMessage('');
      setEmailAddress('');
      setSubject('');
      setBody('');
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
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            {t('email.sendEmail')}
          </DialogTitle>
          <DialogDescription>
            {t('email.sendTo', { document: documentName })}
          </DialogDescription>
        </DialogHeader>

        {checkingSmtp ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : status === 'idle' ? (
          <div className="space-y-4">
            {/* Email Address */}
            <div className="space-y-2">
              <Label htmlFor="emailAddress">{t('email.emailAddress')} *</Label>
              <Input
                id="emailAddress"
                type="email"
                placeholder={t('email.recipientPlaceholder')}
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
              />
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
                {placeholders.slice(0, 4).map((p) => (
                  <Badge
                    key={p}
                    variant="outline"
                    className="cursor-pointer hover:bg-accent text-xs"
                    onClick={() => insertPlaceholder(p, 'subject')}
                  >
                    {'{' + p + '}'}
                  </Badge>
                ))}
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
                sampleData={rowData}
                minRows={5}
              />
              <p className="text-xs text-muted-foreground">
                {t('email.formatHint')}
              </p>
            </div>

            {/* Attach Document */}
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="attachDoc"
                checked={attachDocument}
                onChange={(e) => setAttachDocument(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <Label htmlFor="attachDoc" className="flex items-center gap-2">
                <Paperclip className="h-4 w-4" />
                {t('email.attachDocument')}
              </Label>
            </div>

            {/* Buttons */}
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={handleClose} className="flex-1">
                {t('common.cancel')}
              </Button>
              <Button
                onClick={handleSend}
                className="flex-1"
                disabled={!emailAddress || !subject || !body}
              >
                <Send className="h-4 w-4 me-2" />
                {t('email.sendEmail')}
              </Button>
            </div>
          </div>
        ) : status === 'sending' ? (
          <div className="flex flex-col items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">{t('email.sendingEmail')}</p>
          </div>
        ) : status === 'success' ? (
          <div className="flex flex-col items-center justify-center py-8">
            <CheckCircle2 className="h-12 w-12 text-green-500 mb-4" />
            <p className="text-lg font-medium mb-2">{t('email.emailSentSuccess')}</p>
            <p className="text-sm text-muted-foreground mb-4">
              {t('email.successfullySentTo', { email: emailAddress })}
            </p>
            <Button onClick={handleClose}>{t('common.close')}</Button>
          </div>
        ) : status === 'error' ? (
          <div className="space-y-4 py-4">
            <div className="flex flex-col items-center">
              <XCircle className="h-12 w-12 text-red-500 mb-4" />
              <p className="text-lg font-medium mb-2">{t('email.failedToSend')}</p>
              <p className="text-sm text-muted-foreground text-center">{errorMessage}</p>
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
