"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet, Trash2, Eye } from "lucide-react";
import type { ExcelFile } from "@/hooks/use-excel-files";

// ============================================================================
// Types
// ============================================================================

interface ExcelFileCardProps {
  file: ExcelFile;
  onView: (fileId: string) => void;
  onDelete: (id: string, name: string) => void;
  formatFileSize: (bytes?: number) => string;
  formatDate: (dateString: string) => string;
}

// ============================================================================
// Component
// ============================================================================

export function ExcelFileCard({
  file,
  onView,
  onDelete,
  formatFileSize,
  formatDate,
}: ExcelFileCardProps) {
  return (
    <Card className="p-6 hover:shadow-lg transition-shadow">
      {/* File Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="p-2 bg-primary/10 rounded-lg flex-shrink-0">
            <FileSpreadsheet className="w-6 h-6 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h3
              className="font-semibold text-foreground truncate"
              title={file.name}
            >
              {file.name}
            </h3>
            <p
              className="text-xs text-muted-foreground truncate"
              title={file.originalName}
            >
              {file.originalName}
            </p>
          </div>
        </div>
      </div>

      {/* File Stats */}
      <div className="space-y-2 mb-4">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Rows:</span>
          <span className="font-medium">{file.totalRows.toLocaleString()}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Columns:</span>
          <span className="font-medium">{file.totalColumns}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Header Row:</span>
          <span className="font-medium">{file.headerRowNumber}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">File Size:</span>
          <span className="font-medium">{formatFileSize(file.fileSize)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Sheets:</span>
          <span className="font-medium">{file.sheetNames.length}</span>
        </div>
      </div>

      {/* Usage Stats */}
      <div className="border-t pt-4 mb-4">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Used in Jobs:</span>
          <span className="font-medium text-primary">{file._count.jobs}</span>
        </div>
        <div className="flex justify-between text-sm mt-1">
          <span className="text-muted-foreground">Used in Mappings:</span>
          <span className="font-medium text-purple-600">
            {file._count.mappings}
          </span>
        </div>
      </div>

      {/* Columns Preview */}
      <div className="mb-4">
        <p className="text-xs text-muted-foreground mb-2">Columns:</p>
        <div className="flex flex-wrap gap-1">
          {file.columns.slice(0, 3).map((col, idx) => (
            <span
              key={idx}
              className="inline-block px-2 py-1 bg-muted text-foreground/90 text-xs rounded"
            >
              {col}
            </span>
          ))}
          {file.columns.length > 3 && (
            <span className="inline-block px-2 py-1 bg-muted text-foreground/90 text-xs rounded">
              +{file.columns.length - 3} more
            </span>
          )}
        </div>
      </div>

      {/* Timestamp */}
      <p className="text-xs text-muted-foreground mb-4">
        Uploaded: {formatDate(file.createdAt)}
      </p>

      {/* Actions */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => onView(file.id)}
        >
          <Eye className="w-4 h-4 mr-1" />
          View
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onDelete(file.id, file.name)}
        >
          <Trash2 className="w-4 h-4 text-red-600" />
        </Button>
      </div>
    </Card>
  );
}
