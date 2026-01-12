"use client";

import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2 } from "lucide-react";
import type { ExcelPreviewData } from "@/hooks/use-excel-files";

// ============================================================================
// Types
// ============================================================================

interface ExcelPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previewData: ExcelPreviewData | null;
  loading: boolean;
  formatFileSize: (bytes?: number) => string;
}

// ============================================================================
// Component
// ============================================================================

export function ExcelPreviewDialog({
  open,
  onOpenChange,
  previewData,
  loading,
  formatFileSize,
}: ExcelPreviewDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">
            {previewData?.name || t('excel.filePreview')}
          </DialogTitle>
          <DialogDescription>
            {previewData?.originalName && (
              <span className="text-sm text-muted-foreground">
                {t('excel.originalFilename', { name: previewData.originalName })}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="ms-3 text-muted-foreground">{t('excel.loadingExcelData')}</p>
          </div>
        ) : previewData ? (
          <div className="flex-1 overflow-hidden flex flex-col">
            {/* File Metadata */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 p-4 bg-background rounded-lg">
              <div>
                <p className="text-xs text-muted-foreground">{t('excel.totalRows')}</p>
                <p className="text-lg font-semibold">
                  {previewData.totalRows.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('excel.totalColumns')}</p>
                <p className="text-lg font-semibold">
                  {previewData.totalColumns}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('excel.headerRow')}</p>
                <p className="text-lg font-semibold">
                  {previewData.headerRowNumber}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('excel.fileSize')}</p>
                <p className="text-lg font-semibold">
                  {formatFileSize(previewData.fileSize)}
                </p>
              </div>
            </div>

            {/* Sheets Info */}
            {previewData.sheetNames.length > 0 && (
              <div className="mb-4">
                <p className="text-sm font-semibold text-foreground/90 mb-2">
                  {t('excel.sheets')} ({previewData.sheetNames.length}):
                </p>
                <div className="flex flex-wrap gap-2">
                  {previewData.sheetNames.map((sheet, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 bg-primary/10 text-foreground dark:text-foreground text-sm rounded-full"
                    >
                      {sheet}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Data Table */}
            <div className="flex-1 overflow-auto border rounded-lg">
              <Table>
                <TableHeader sticky>
                  <TableRow>
                    <TableHead className="font-bold text-foreground w-12 text-center">
                      #
                    </TableHead>
                    {previewData.columns.map((col, idx) => (
                      <TableHead
                        key={idx}
                        className="font-bold text-foreground min-w-[120px]"
                      >
                        {col}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewData.rows.map((row, rowIdx) => (
                    <TableRow key={rowIdx} className="hover:bg-background">
                      <TableCell className="text-center text-muted-foreground font-mono text-sm">
                        {rowIdx + 1}
                      </TableCell>
                      {previewData.columns.map((col, colIdx) => (
                        <TableCell key={colIdx} className="text-sm">
                          {row[col] !== null && row[col] !== undefined ? (
                            String(row[col])
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Footer Info */}
            <div className="mt-4 p-3 bg-accent border border-accent rounded-lg">
              <p className="text-sm text-foreground dark:text-foreground">
                <strong>{t('common.preview')}:</strong> {t('excel.showingPreview', { shown: previewData.rows.length, total: previewData.totalRows.toLocaleString() })}
              </p>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
