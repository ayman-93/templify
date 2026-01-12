/**
 * Email History Dialog
 *
 * Displays email sending history from NotificationLog for a job.
 * Shows sent/failed emails with timestamps and error messages.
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
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, CheckCircle2, XCircle, Mail, RefreshCw } from 'lucide-react';
import { ipc } from '@/lib/ipc';
import { loggers } from '@shared/utils/logger';

const logger = loggers.ui;

// ============================================================================
// Types
// ============================================================================

interface EmailLog {
  id: string;
  rowIndex: number;
  recipient: string;
  status: 'SENT' | 'FAILED';
  errorMessage?: string;
  sentAt: string;
}

interface EmailHistoryResponse {
  jobId: string;
  logs: EmailLog[];
  summary: {
    total: number;
    sent: number;
    failed: number;
  };
}

export interface EmailHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
}

// ============================================================================
// Component
// ============================================================================

export function EmailHistoryDialog({
  open,
  onOpenChange,
  jobId,
}: EmailHistoryDialogProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<EmailLog[]>([]);
  const [summary, setSummary] = useState<{ total: number; sent: number; failed: number } | null>(null);
  const [filter, setFilter] = useState<'all' | 'sent' | 'failed'>('all');

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const response = await ipc.emailSending.getJobHistory<EmailHistoryResponse>(jobId);
      setLogs(response.logs);
      setSummary(response.summary);
    } catch (error) {
      logger.error('Failed to fetch email history', { error });
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  // Fetch email history when dialog opens
  useEffect(() => {
    if (open && jobId) {
      fetchHistory();
    }
  }, [open, jobId, fetchHistory]);

  // Filter logs based on selected filter
  const filteredLogs = logs.filter((log) => {
    if (filter === 'all') return true;
    if (filter === 'sent') return log.status === 'SENT';
    if (filter === 'failed') return log.status === 'FAILED';
    return true;
  });

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            {t('email.history')}
          </DialogTitle>
          <DialogDescription>
            {t('email.viewHistory')}
          </DialogDescription>
        </DialogHeader>

        {/* Summary and Filter */}
        <div className="flex items-center justify-between py-2">
          {summary && (
            <div className="flex items-center gap-4">
              <Badge variant="secondary">
                {summary.total} {t('email.total')}
              </Badge>
              <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                {summary.sent} {t('email.sent')}
              </Badge>
              <Badge variant="secondary" className="bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">
                {summary.failed} {t('common.failed')}
              </Badge>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Select value={filter} onValueChange={(value) => setFilter(value as typeof filter)}>
              <SelectTrigger className="w-32">
                <SelectValue placeholder={t('common.filter')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('common.all')}</SelectItem>
                <SelectItem value="sent">{t('email.sent')}</SelectItem>
                <SelectItem value="failed">{t('common.failed')}</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" onClick={fetchHistory} disabled={loading} aria-label={t('email.refreshHistory')}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto border rounded-md">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Mail className="h-12 w-12 opacity-50 mb-4" />
              <p>{t('email.noHistory')}</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">{t('email.row')}</TableHead>
                  <TableHead>{t('email.recipient')}</TableHead>
                  <TableHead className="w-24">{t('documents.status')}</TableHead>
                  <TableHead className="w-40">{t('email.sentAt')}</TableHead>
                  <TableHead>{t('common.error')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-mono">{log.rowIndex}</TableCell>
                    <TableCell className="font-mono text-sm">{log.recipient}</TableCell>
                    <TableCell>
                      {log.status === 'SENT' ? (
                        <div className="flex items-center gap-1 text-green-600">
                          <CheckCircle2 className="h-4 w-4" />
                          <span className="text-sm">{t('email.sent')}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-red-600">
                          <XCircle className="h-4 w-4" />
                          <span className="text-sm">{t('common.failed')}</span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(log.sentAt)}
                    </TableCell>
                    <TableCell className="text-sm text-red-600 max-w-xs truncate">
                      {log.errorMessage || '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.close')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
