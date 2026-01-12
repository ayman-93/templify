/**
 * Single WhatsApp Dialog
 *
 * Lightweight dialog for sending a WhatsApp message for a single document.
 * Pre-populates phone number from document rowData if available.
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
import { Textarea } from '@/components/ui/textarea';
import {
  MessageCircle,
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

export interface SingleWhatsAppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  documentName: string;
  rowData: Record<string, unknown>;
  mapping: Record<string, string>;
  preselectedPhoneColumn?: string;
}

interface WhatsAppStatus {
  isConnected: boolean;
  phoneNumber: string | null;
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
 * Detect phone number from row data
 */
function detectPhoneFromRowData(
  rowData: Record<string, unknown>,
  phoneColumn?: string
): string {
  // First try the specified phone column
  if (phoneColumn && rowData[phoneColumn]) {
    return String(rowData[phoneColumn]);
  }

  // Otherwise look for common phone column names
  const phonePatterns = [
    /^phone$/i,
    /^mobile$/i,
    /^tel$/i,
    /^telephone$/i,
    /^cell$/i,
    /^phone[-_]?number$/i,
    /^mobile[-_]?number$/i,
  ];

  for (const [key, value] of Object.entries(rowData)) {
    if (
      phonePatterns.some((p) => p.test(key)) ||
      key.toLowerCase().includes('phone') ||
      key.toLowerCase().includes('mobile')
    ) {
      if (value) {
        return String(value);
      }
    }
  }

  return '';
}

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

export function SingleWhatsAppDialog({
  open,
  onOpenChange,
  documentId,
  documentName,
  rowData,
  mapping,
  preselectedPhoneColumn,
}: SingleWhatsAppDialogProps) {
  const { t } = useTranslation();
  const placeholders = Object.keys(mapping);

  // Form state
  const [phoneNumber, setPhoneNumber] = useState('');
  const [message, setMessage] = useState('');
  const [attachDocument, setAttachDocument] = useState(true);

  // WhatsApp check
  const [whatsappConnected, setWhatsappConnected] = useState<boolean | null>(null);
  const [connectedPhone, setConnectedPhone] = useState<string | null>(null);
  const [checkingConnection, setCheckingConnection] = useState(true);

  // Sending state
  const [status, setStatus] = useState<SendStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const { success, error: showError } = useNotification();

  // Auto-populate phone number from row data
  useEffect(() => {
    if (open && !phoneNumber) {
      const detectedPhone = detectPhoneFromRowData(rowData, preselectedPhoneColumn);
      if (detectedPhone) {
        setPhoneNumber(detectedPhone);
      }
    }
  }, [open, rowData, preselectedPhoneColumn, phoneNumber]);

  // Check WhatsApp connection on open
  useEffect(() => {
    if (open) {
      checkWhatsAppConnection();
    }
  }, [open]);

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
    if (!phoneNumber.trim()) {
      showError(t('whatsapp.phoneRequired'));
      return;
    }
    if (!message.trim()) {
      showError(t('whatsapp.messageRequired'));
      return;
    }

    setStatus('sending');
    setErrorMessage('');

    try {
      await ipc.whatsappSending.sendSingle<SendSingleResult>({
        documentId,
        phoneNumber: phoneNumber.trim(),
        message,
        attachDocument,
      });

      setStatus('success');
      success(t('whatsapp.messageSentSuccess'));
    } catch (err) {
      setStatus('error');
      const msg = err instanceof Error ? err.message : t('whatsapp.failedToSend');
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
      setPhoneNumber('');
      setMessage('');
    }, 200);
  };

  // Generate message preview
  const messagePreview = rowData && Object.keys(rowData).length > 0
    ? applyPlaceholders(message, rowData)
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
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            {t('whatsapp.sendMessage')}
          </DialogTitle>
          <DialogDescription>
            {t('whatsapp.sendTo', { document: documentName })}
            {connectedPhone && (
              <span className="block mt-1 text-green-600">
                {t('settings.connectedAs', { phone: connectedPhone })}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {checkingConnection ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : status === 'idle' ? (
          <div className="space-y-4">
            {/* Phone Number */}
            <div className="space-y-2">
              <Label htmlFor="phoneNumber">{t('whatsapp.phoneNumber')} *</Label>
              <Input
                id="phoneNumber"
                type="tel"
                placeholder={t('whatsapp.phonePlaceholder')}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t('whatsapp.phoneHint')}
              </p>
            </div>

            {/* Message */}
            <div className="space-y-2">
              <Label htmlFor="message">{t('whatsapp.message')} *</Label>
              <Textarea
                id="message"
                placeholder={t('whatsapp.messagePlaceholder')}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
              />
              <div className="flex flex-wrap gap-1">
                <span className="text-xs text-muted-foreground me-2">{t('email.insertPlaceholder')}</span>
                {placeholders.slice(0, 5).map((p) => (
                  <Badge
                    key={p}
                    variant="outline"
                    className="cursor-pointer hover:bg-accent text-xs"
                    onClick={() => insertPlaceholder(p)}
                  >
                    {'{' + p + '}'}
                  </Badge>
                ))}
                {placeholders.length > 5 && (
                  <Badge variant="secondary" className="text-xs">
                    +{placeholders.length - 5}
                  </Badge>
                )}
              </div>
            </div>

            {/* Message Preview */}
            {message && (
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">{t('whatsapp.preview')}</Label>
                <div className="p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                  <p className="text-sm whitespace-pre-wrap">{messagePreview}</p>
                </div>
              </div>
            )}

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
                {t('whatsapp.attachDocument')}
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
                disabled={!phoneNumber || !message}
              >
                <Send className="h-4 w-4 me-2" />
                {t('whatsapp.sendMessage')}
              </Button>
            </div>
          </div>
        ) : status === 'sending' ? (
          <div className="flex flex-col items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">{t('whatsapp.sendingMessage')}</p>
          </div>
        ) : status === 'success' ? (
          <div className="flex flex-col items-center justify-center py-8">
            <CheckCircle2 className="h-12 w-12 text-green-500 mb-4" />
            <p className="text-lg font-medium mb-2">{t('whatsapp.messageSentSuccess')}</p>
            <p className="text-sm text-muted-foreground mb-4">
              {t('whatsapp.successfullySentTo', { phone: phoneNumber })}
            </p>
            <Button onClick={handleClose}>{t('common.close')}</Button>
          </div>
        ) : status === 'error' ? (
          <div className="space-y-4 py-4">
            <div className="flex flex-col items-center">
              <XCircle className="h-12 w-12 text-red-500 mb-4" />
              <p className="text-lg font-medium mb-2">{t('whatsapp.failedToSend')}</p>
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
