"use client";

import { useState, useEffect, useCallback } from "react";
import { useNotification } from "@/hooks/use-notification";
import { ipc } from "@/lib/ipc";
import { loggers } from "@shared/shared/utils/logger";
import type { ExcelRow } from "@shared/shared/types";

// ============================================================================
// Types
// ============================================================================

export interface ExcelFile {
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

export interface ExcelPreviewData {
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

interface ExcelListResponse {
  excelFiles: ExcelFile[];
}

// ============================================================================
// Hook Return Type
// ============================================================================

export interface UseExcelFilesReturn {
  // Data
  excelFiles: ExcelFile[];
  filteredFiles: ExcelFile[];
  loading: boolean;

  // Search
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // Preview dialog
  previewDialogOpen: boolean;
  setPreviewDialogOpen: (open: boolean) => void;
  previewData: ExcelPreviewData | null;
  loadingPreview: boolean;

  // Handlers
  handleDelete: (id: string, name: string) => Promise<void>;
  handleViewExcel: (fileId: string) => Promise<void>;
  refetch: () => Promise<void>;

  // Utilities
  formatFileSize: (bytes?: number) => string;
  formatDate: (dateString: string) => string;
}

// ============================================================================
// Hook Implementation
// ============================================================================

export function useExcelFiles(): UseExcelFilesReturn {
  const [excelFiles, setExcelFiles] = useState<ExcelFile[]>([]);
  const [filteredFiles, setFilteredFiles] = useState<ExcelFile[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // Preview dialog state
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewData, setPreviewData] = useState<ExcelPreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const { success, error } = useNotification();

  // ---------------------------------------------------------------------------
  // Fetch Excel Files
  // ---------------------------------------------------------------------------

  const fetchExcelFiles = useCallback(async () => {
    try {
      setLoading(true);
      const data = await ipc.excel.list<ExcelListResponse>();
      setExcelFiles(data.excelFiles || []);
      setFilteredFiles(data.excelFiles || []);
    } catch (err) {
      loggers.excel.error("Error fetching Excel files:", {
        error: err instanceof Error ? err.message : err,
      });
      error("Failed to load Excel files");
    } finally {
      setLoading(false);
    }
  }, [error]);

  // ---------------------------------------------------------------------------
  // Effects
  // ---------------------------------------------------------------------------

  useEffect(() => {
    fetchExcelFiles();
  }, [fetchExcelFiles]);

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

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleDelete = useCallback(
    async (id: string, name: string) => {
      if (
        !confirm(
          `Are you sure you want to delete "${name}"? This action cannot be undone.`
        )
      ) {
        return;
      }

      try {
        await ipc.excel.delete(id);
        success("Excel file deleted successfully");
        fetchExcelFiles();
      } catch (err) {
        loggers.excel.error("Error deleting Excel file:", {
          error: err instanceof Error ? err.message : err,
        });
        error("Failed to delete Excel file");
      }
    },
    [success, error, fetchExcelFiles]
  );

  const handleViewExcel = useCallback(
    async (fileId: string) => {
      setLoadingPreview(true);
      setPreviewDialogOpen(true);

      try {
        const data = await ipc.excel.get<ExcelPreviewData>(fileId);
        setPreviewData(data);
      } catch (err) {
        loggers.excel.error("Error loading Excel preview:", {
          error: err instanceof Error ? err.message : err,
        });
        error("Failed to load Excel preview");
        setPreviewDialogOpen(false);
      } finally {
        setLoadingPreview(false);
      }
    },
    [error]
  );

  // ---------------------------------------------------------------------------
  // Utility Functions
  // ---------------------------------------------------------------------------

  const formatFileSize = useCallback((bytes?: number): string => {
    if (!bytes) return "Unknown";
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  }, []);

  const formatDate = useCallback((dateString: string): string => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, []);

  // ---------------------------------------------------------------------------
  // Return
  // ---------------------------------------------------------------------------

  return {
    // Data
    excelFiles,
    filteredFiles,
    loading,

    // Search
    searchQuery,
    setSearchQuery,

    // Preview dialog
    previewDialogOpen,
    setPreviewDialogOpen,
    previewData,
    loadingPreview,

    // Handlers
    handleDelete,
    handleViewExcel,
    refetch: fetchExcelFiles,

    // Utilities
    formatFileSize,
    formatDate,
  };
}
