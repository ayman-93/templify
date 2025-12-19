'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Download, FileText, ChevronLeft, ChevronRight, Eye } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { PdfPreviewDialog } from './pdf-preview-dialog';
import { useNotification } from '@/hooks/use-notification';
import { ipc, ipcBufferToBlob, downloadBlob } from '@/lib/ipc';
import { loggers } from '@shared/shared/utils/logger';

interface Document {
  id: string;
  rowIndex: number;
  fileName: string;
  fileSize: number | null;
  generatedAt: string;
}

interface DocumentListProps {
  jobId: string;
  documents: Document[];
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

export function DocumentList({ jobId, documents }: DocumentListProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [previewDocument, setPreviewDocument] = useState<{
    id: string;
    fileName: string;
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
      error("Failed to download document");
    } finally {
      setDownloading(null);
    }
  };

  if (documents.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <FileText className="h-12 w-12 mx-auto mb-2 opacity-20" />
        <p>No documents generated</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[100px]">Row #</TableHead>
              <TableHead>File Name</TableHead>
              <TableHead className="w-[120px]">Size</TableHead>
              <TableHead className="w-[140px]">Generated</TableHead>
              <TableHead className="w-[140px] text-right">Actions</TableHead>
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
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setPreviewDocument({ id: doc.id, fileName: doc.fileName })
                      }
                      title="Preview PDF"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownload(doc.id, doc.fileName)}
                      disabled={downloading === doc.id}
                      title="Download PDF"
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

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2">
          <p className="text-sm text-muted-foreground">
            Showing {startIndex + 1} to {Math.min(endIndex, documents.length)}{' '}
            of {documents.length} documents
          </p>
          <div className="flex space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              Next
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
    </div>
  );
}
