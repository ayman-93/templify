"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Search,
  FileSpreadsheet,
  Upload,
  Trash2,
  Eye,
  Loader2,
} from "lucide-react";
import type { ExcelRow } from "@/shared/types";

interface ExcelFile {
  id: string;
  name: string;
  filePath: string;
  originalName: string;
  headerRowNumber: number;
  totalRows: number;
  totalColumns: number;
  columns: string[];
  sheetNames: string[];
  fileSize?: number;
  createdAt: string;
  _count: {
    jobs: number;
    mappings: number;
  };
}

interface ExcelPreviewData {
  id: string;
  name: string;
  originalName: string;
  headerRowNumber: number;
  totalRows: number;
  totalColumns: number;
  columns: string[];
  rows: ExcelRow[];
  rowCount: number;
  sheetNames: string[];
  fileSize?: number;
  uploadedAt: string;
}

export default function ExcelPage() {
  const [excelFiles, setExcelFiles] = useState<ExcelFile[]>([]);
  const [filteredFiles, setFilteredFiles] = useState<ExcelFile[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // Preview dialog state
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewData, setPreviewData] = useState<ExcelPreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    fetchExcelFiles();
  }, []);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredFiles(excelFiles);
    } else {
      const query = searchQuery.toLowerCase();
      setFilteredFiles(
        excelFiles.filter(
          (file) =>
            file.name.toLowerCase().includes(query) ||
            file.originalName.toLowerCase().includes(query) ||
            file.columns.some((col) => col.toLowerCase().includes(query))
        )
      );
    }
  }, [searchQuery, excelFiles]);

  const fetchExcelFiles = async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/excel/list");
      if (!response.ok) throw new Error("Failed to fetch Excel files");
      const data = await response.json();
      setExcelFiles(data.excelFiles || []);
      setFilteredFiles(data.excelFiles || []);
    } catch (error) {
      console.error("Error fetching Excel files:", error);
      alert("Failed to load Excel files");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (
      !confirm(
        `Are you sure you want to delete "${name}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/excel/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Failed to delete Excel file");

      alert("Excel file deleted successfully");
      fetchExcelFiles();
    } catch (error) {
      console.error("Error deleting Excel file:", error);
      alert("Failed to delete Excel file");
    }
  };

  const handleViewExcel = async (fileId: string) => {
    setLoadingPreview(true);
    setPreviewDialogOpen(true);

    try {
      const response = await fetch(`/api/excel/${fileId}`);
      if (!response.ok) throw new Error("Failed to fetch Excel data");

      const data = await response.json();
      setPreviewData(data);
    } catch (error) {
      console.error("Error loading Excel preview:", error);
      alert("Failed to load Excel preview");
      setPreviewDialogOpen(false);
    } finally {
      setLoadingPreview(false);
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "Unknown";
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Excel Files</h1>
            <p className="text-muted-foreground mt-1">
              Manage your uploaded Excel data sources
            </p>
          </div>
          <Link href="/">
            <Button className="flex items-center gap-2">
              <Upload className="w-4 h-4" />
              Upload Excel
            </Button>
          </Link>
        </div>

        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-5 h-5" />
            <Input
              type="text"
              placeholder="Search by name, filename, or columns..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="text-muted-foreground mt-4">Loading Excel files...</p>
          </div>
        ) : filteredFiles.length === 0 ? (
          /* Empty State */
          <Card className="text-center py-12">
            <FileSpreadsheet className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">
              {searchQuery
                ? "No Excel files found"
                : "No Excel files uploaded yet"}
            </h3>
            <p className="text-muted-foreground mb-6">
              {searchQuery
                ? "Try adjusting your search query"
                : "Upload an Excel file to get started with document generation"}
            </p>
            {!searchQuery && (
              <Link href="/">
                <Button>
                  <Upload className="w-4 h-4 mr-2" />
                  Upload Excel File
                </Button>
              </Link>
            )}
          </Card>
        ) : (
          /* Excel Files Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredFiles.map((file) => (
              <Card
                key={file.id}
                className="p-6 hover:shadow-lg transition-shadow"
              >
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
                    <span className="font-medium">
                      {file.totalRows.toLocaleString()}
                    </span>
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
                    <span className="font-medium">
                      {formatFileSize(file.fileSize)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Sheets:</span>
                    <span className="font-medium">
                      {file.sheetNames.length}
                    </span>
                  </div>
                </div>

                {/* Usage Stats */}
                <div className="border-t pt-4 mb-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Used in Jobs:</span>
                    <span className="font-medium text-primary">
                      {file._count.jobs}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm mt-1">
                    <span className="text-muted-foreground">
                      Used in Mappings:
                    </span>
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
                    onClick={() => handleViewExcel(file.id)}
                  >
                    <Eye className="w-4 h-4 mr-1" />
                    View
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDelete(file.id, file.name)}
                  >
                    <Trash2 className="w-4 h-4 text-red-600" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Excel Preview Dialog */}
        <Dialog open={previewDialogOpen} onOpenChange={setPreviewDialogOpen}>
          <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold">
                {previewData?.name || "Excel File Preview"}
              </DialogTitle>
              <DialogDescription>
                {previewData?.originalName && (
                  <span className="text-sm text-muted-foreground">
                    Original filename: {previewData.originalName}
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>

            {loadingPreview ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <p className="ml-3 text-muted-foreground">
                  Loading Excel data...
                </p>
              </div>
            ) : previewData ? (
              <div className="flex-1 overflow-hidden flex flex-col">
                {/* File Metadata */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 p-4 bg-background rounded-lg">
                  <div>
                    <p className="text-xs text-muted-foreground">Total Rows</p>
                    <p className="text-lg font-semibold">
                      {previewData.totalRows.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Total Columns
                    </p>
                    <p className="text-lg font-semibold">
                      {previewData.totalColumns}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Header Row</p>
                    <p className="text-lg font-semibold">
                      {previewData.headerRowNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">File Size</p>
                    <p className="text-lg font-semibold">
                      {formatFileSize(previewData.fileSize)}
                    </p>
                  </div>
                </div>

                {/* Sheets Info */}
                {previewData.sheetNames.length > 0 && (
                  <div className="mb-4">
                    <p className="text-sm font-semibold text-foreground/90 mb-2">
                      Sheets ({previewData.sheetNames.length}):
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
                    <TableHeader className="sticky top-0 bg-muted z-10">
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
                    <strong>Preview:</strong> Showing {previewData.rows.length}{" "}
                    of {previewData.totalRows.toLocaleString()} rows
                  </p>
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
