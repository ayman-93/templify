'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Download, FileText, ChevronLeft, ChevronRight, Eye, Mail, MessageCircle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { SingleEmailDialog } from '@/components/email/SingleEmailDialog';
import { SingleWhatsAppDialog } from '@/components/whatsapp/SingleWhatsAppDialog';
import { useNotification } from '@/hooks/use-notification';
import { ipc, ipcBufferToBlob, downloadBlob } from '@/lib/ipc';
import { loggers } from '@shared/utils/logger';

interface Document {
  id: string;
  rowIndex: number;
  fileName: string;
  fileSize: number | null;
  generatedAt: string;
  rowData?: Record<string, unknown>;
  emailSent?: boolean;
  whatsappSent?: boolean;
}

interface DocumentListProps {
  jobId: string;
  documents: Document[];
  mapping?: Record<string, string>;
  emailColumn?: string;
  phoneColumn?: string;
  onSendComplete?: () => void;
}

interface DownloadResponse {
  buffer: ArrayBuffer | number[];
  fileName: string;
  contentType: string;
}

const ITEMS_PER_PAGE = 10;

function formatFileSize(bytes: number | null): string {
  if (!bytes) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentList({ jobId, documents, mapping = {}, emailColumn, phoneColumn, onSendComplete }: DocumentListProps) {
  const { t } = useTranslation();
  const [currentPage, setCurrentPage] = useState(1);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [previewDocument, setPreviewDocument] = useState<{
    id: string;
    fileName: string;
  } | null>(null);
  const [emailDocument, setEmailDocument] = useState<{
    id: string;
    fileName: string;
    rowData: Record<string, unknown>;
  } | null>(null);
  const [whatsappDocument, setWhatsappDocument] = useState<{
    id: string;
    fileName: string;
    rowData: Record<string, unknown>;
  } | null>(null);

  const { error } = useNotification();

  const totalPages = Math.ceil(documents.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const currentDocuments = documents.slice(startIndex, endIndex);

  const handleDownload = async (documentId: string, fileName: string) => {
    setDownloading(documentId);
    try {
      const response = await ipc.generation.downloadDocument<DownloadResponse>(
        jobId,
        documentId
      );

      // Convert IPC buffer to Blob and trigger download
      const blob = ipcBufferToBlob(response);
      downloadBlob(blob, fileName);
    } catch (err) {
      loggers.generation.error('Download error:', { error: err instanceof Error ? err.message : err });
      error(t('errors.downloadFailed'));
    } finally {
      setDownloading(null);
    }
  };

  if (documents.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <FileText className="h-12 w-12 mx-auto mb-2 opacity-20" />
        <p>{t('generation.noDocuments')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[100px]">{t('generation.rowNumber')}</TableHead>
              <TableHead>{t('generation.fileName')}</TableHead>
              <TableHead className="w-[120px]">{t('generation.size')}</TableHead>
              <TableHead className="w-[140px]">{t('generation.generatedAt')}</TableHead>
              <TableHead className="w-[120px]">{t('generation.sentVia')}</TableHead>
              <TableHead className="w-[140px] text-end">{t('common.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {currentDocuments.map((doc) => (
              <TableRow key={doc.id}>
                <TableCell className="font-mono font-medium">
                  {doc.rowIndex}
                </TableCell>
                <TableCell className="font-medium">
                  <div className="flex items-center space-x-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span>{doc.fileName}</span>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatFileSize(doc.fileSize)}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {formatDistanceToNow(new Date(doc.generatedAt), {
                    addSuffix: true,
                  })}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {doc.emailSent && (
                      <Badge variant="outline" className="text-xs px-1.5 py-0 h-5 bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                        <Mail className="h-3 w-3 me-0.5" />
                        {t('common.email')}
                      </Badge>
                    )}
                    {doc.whatsappSent && (
                      <Badge variant="outline" className="text-xs px-1.5 py-0 h-5 bg-green-50 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800">
                        <MessageCircle className="h-3 w-3 me-0.5" />
                        {t('common.whatsapp')}
                      </Badge>
                    )}
                    {!doc.emailSent && !doc.whatsappSent && (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-end">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setPreviewDocument({ id: doc.id, fileName: doc.fileName })
                      }
                      title={t('generation.previewPdf')}
                      aria-label={t('generation.previewPdf')}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownload(doc.id, doc.fileName)}
                      disabled={downloading === doc.id}
                      title={t('generation.downloadPdf')}
                      aria-label={t('generation.downloadPdf')}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setEmailDocument({
                          id: doc.id,
                          fileName: doc.fileName,
                          rowData: doc.rowData || {},
                        })
                      }
                      title={t('generation.emailDocument')}
                      aria-label={t('generation.emailDocument')}
                    >
                      <Mail className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setWhatsappDocument({
                          id: doc.id,
                          fileName: doc.fileName,
                          rowData: doc.rowData || {},
                        })
                      }
                      title={t('generation.whatsappDocument')}
                      aria-label={t('generation.whatsappDocument')}
                    >
                      <MessageCircle className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2">
          <p className="text-sm text-muted-foreground">
            {t('generation.showingDocuments', { start: startIndex + 1, end: Math.min(endIndex, documents.length), total: documents.length })}
          </p>
          <div className="flex space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="h-4 w-4" />
              {t('common.previous')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              {t('common.next')}
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <PdfPreviewDialog
        open={!!previewDocument}
        onOpenChange={(open) => !open && setPreviewDocument(null)}
        documentId={previewDocument?.id ?? ''}
        fileName={previewDocument?.fileName ?? ''}
        jobId={jobId}
      />

      <SingleEmailDialog
        open={!!emailDocument}
        onOpenChange={(open) => {
          if (!open) {
            setEmailDocument(null);
            onSendComplete?.();
          }
        }}
        documentId={emailDocument?.id ?? ''}
        documentName={emailDocument?.fileName ?? ''}
        rowData={emailDocument?.rowData ?? {}}
        mapping={mapping}
        preselectedEmailColumn={emailColumn}
      />

      <SingleWhatsAppDialog
        open={!!whatsappDocument}
        onOpenChange={(open) => {
          if (!open) {
            setWhatsappDocument(null);
            onSendComplete?.();
          }
        }}
        documentId={whatsappDocument?.id ?? ''}
        documentName={whatsappDocument?.fileName ?? ''}
        rowData={whatsappDocument?.rowData ?? {}}
        mapping={mapping}
        preselectedPhoneColumn={phoneColumn}
      />
    </div>
  );
}
