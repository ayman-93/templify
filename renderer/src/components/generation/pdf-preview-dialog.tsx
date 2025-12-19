"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Loader2, FileText } from "lucide-react";
import { ipc, ipcBufferToBlob } from "@/lib/ipc";

interface PdfPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  fileName: string;
  jobId: string;
}

interface DownloadResponse {
  buffer: ArrayBuffer | number[];
  fileName: string;
  contentType: string;
}

export function PdfPreviewDialog({
  open,
  onOpenChange,
  documentId,
  fileName,
  jobId,
}: PdfPreviewDialogProps) {
  const [loading, setLoading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      return;
    }

    const fetchPdf = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await ipc.generation.downloadDocument<DownloadResponse>(
          jobId,
          documentId
        );

        // Convert IPC buffer to Blob
        const blob = ipcBufferToBlob(response);
        const url = URL.createObjectURL(blob);
        setPdfUrl(url);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load PDF");
      } finally {
        setLoading(false);
      }
    };

    fetchPdf();

    // Cleanup function to revoke blob URL when dialog closes or dependencies change
    return () => {
      setPdfUrl((currentUrl) => {
        if (currentUrl) {
          URL.revokeObjectURL(currentUrl);
        }
        return null;
      });
    };
  }, [open, documentId, jobId]);

  const handleDownload = () => {
    if (pdfUrl) {
      const link = document.createElement("a");
      link.href = pdfUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl h-[95vh] p-0 gap-0 flex flex-col">
        {/* Header with improved styling */}
        <DialogHeader className="px-6 py-4 border-b shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">
                  {fileName}
                </DialogTitle>
                <p className="text-sm text-muted-foreground mt-0.5">
                  PDF Document Preview
                </p>
              </div>
            </div>
            <Button
              onClick={handleDownload}
              disabled={!pdfUrl || loading}
              size="sm"
              variant="outline"
            >
              <Download className="h-4 w-4 mr-2" />
              Download
            </Button>
          </div>
        </DialogHeader>

        {/* PDF Content Area */}
        <div className="flex-1 min-h-0 relative bg-muted/30">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/95 backdrop-blur-sm z-10">
              <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
              <p className="text-sm text-muted-foreground">Loading PDF...</p>
            </div>
          )}

          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background">
              <div className="text-center max-w-md px-6">
                <div className="p-3 bg-destructive/10 rounded-full w-fit mx-auto mb-4">
                  <FileText className="h-8 w-8 text-destructive" />
                </div>
                <h3 className="text-lg font-semibold mb-2">
                  Failed to Load PDF
                </h3>
                <p className="text-sm text-muted-foreground mb-4">{error}</p>
                <Button
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  size="sm"
                >
                  Close
                </Button>
              </div>
            </div>
          )}

          {pdfUrl && !loading && (
            <iframe
              src={pdfUrl}
              className="w-full h-full"
              title={fileName}
              style={{ border: "none" }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
