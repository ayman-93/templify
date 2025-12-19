import { useState, useEffect, useCallback } from "react";
import { useNotification } from "@/hooks/use-notification";
import { ipc, fileToIpcData } from "@/lib/ipc";
import { loggers } from "@shared/shared/utils/logger";
import type {
  TemplateData,
  ExcelFileData,
  MappingData,
  ExcelRow,
} from "@shared/shared/types";

// Types for Excel data state
export interface ExcelDataState {
  id: string;
  filePath: string;
  fileName: string;
  columns: string[];
  rows: ExcelRow[];
  rowCount: number;
  headerRowNumber: number;
}

// Types for Excel preview state
export interface ExcelPreviewState {
  previewRows?: Array<{
    rowNumber: number;
    cells: Array<string | number | boolean | null>;
  }>;
}

export interface UseHomePageStateReturn {
  // Upload states
  templateFile: File | null;
  setTemplateFile: (f: File | null) => void;
  excelFile: File | null;
  setExcelFile: (f: File | null) => void;
  templateName: string;
  setTemplateName: (s: string) => void;
  templateDescription: string;
  setTemplateDescription: (s: string) => void;
  excelName: string;
  setExcelName: (s: string) => void;
  isUploading: boolean;

  // Data states
  uploadedTemplate: TemplateData | null;
  setUploadedTemplate: (t: TemplateData | null) => void;
  excelData: ExcelDataState | null;
  setExcelData: (d: ExcelDataState | null) => void;
  currentMapping: Record<string, string>;
  setCurrentMapping: (m: Record<string, string>) => void;
  currentMappingId: string;
  setCurrentMappingId: (id: string) => void;
  currentTab: string;
  setCurrentTab: (t: string) => void;

  // Header row selection
  excelPreview: ExcelPreviewState | null;
  selectedHeaderRow: number;
  setSelectedHeaderRow: (n: number) => void;
  showHeaderSelection: boolean;

  // Selection modes
  templateMode: "upload" | "select";
  setTemplateMode: (m: "upload" | "select") => void;
  mappingMode: "create" | "select";
  setMappingMode: (m: "create" | "select") => void;
  excelMode: "upload" | "select";
  setExcelMode: (m: "upload" | "select") => void;

  // Available data
  availableTemplates: TemplateData[];
  availableMappings: MappingData[];
  availableExcelFiles: ExcelFileData[];
  selectedTemplateId: string;
  setSelectedTemplateId: (id: string) => void;
  selectedMappingId: string;
  setSelectedMappingId: (id: string) => void;
  selectedExcelId: string;
  setSelectedExcelId: (id: string) => void;
  isLoadingData: boolean;

  // Handlers
  handleTemplateSelect: (id: string) => Promise<void>;
  handleMappingSelect: (id: string) => Promise<void>;
  handleExcelSelect: (id: string) => Promise<void>;
  handleTemplateUpload: () => Promise<void>;
  handleExcelUpload: () => Promise<void>;
  handleConfirmHeaderRow: () => Promise<void>;
  fetchAvailableData: () => Promise<void>;
}

// Response types for IPC calls
interface TemplatesListResponse {
  templates: TemplateData[];
}

interface MappingsListResponse {
  mappings: MappingData[];
}

interface ExcelListResponse {
  excelFiles: ExcelFileData[];
}

interface ExcelGetResponse {
  filePath: string;
  name?: string;
  originalName?: string;
  columns: string[];
  rows: ExcelRow[];
  rowCount: number;
  headerRowNumber?: number;
}

interface TemplateUploadResponse {
  template: TemplateData;
}

export function useHomePageState(): UseHomePageStateReturn {
  const { success, error } = useNotification();

  // Upload states
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [excelName, setExcelName] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  // Data states
  const [uploadedTemplate, setUploadedTemplate] = useState<TemplateData | null>(null);
  const [excelData, setExcelData] = useState<ExcelDataState | null>(null);
  const [currentMapping, setCurrentMapping] = useState<Record<string, string>>({});
  const [currentMappingId, setCurrentMappingId] = useState<string>("");
  const [currentTab, setCurrentTab] = useState("upload");

  // Header row selection state
  const [excelPreview, setExcelPreview] = useState<ExcelPreviewState | null>(null);
  const [selectedHeaderRow, setSelectedHeaderRow] = useState<number>(1);
  const [showHeaderSelection, setShowHeaderSelection] = useState(false);

  // Selection mode states
  const [templateMode, setTemplateMode] = useState<"upload" | "select">("upload");
  const [mappingMode, setMappingMode] = useState<"create" | "select">("create");
  const [excelMode, setExcelMode] = useState<"upload" | "select">("upload");
  const [availableTemplates, setAvailableTemplates] = useState<TemplateData[]>([]);
  const [availableMappings, setAvailableMappings] = useState<MappingData[]>([]);
  const [availableExcelFiles, setAvailableExcelFiles] = useState<ExcelFileData[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [selectedMappingId, setSelectedMappingId] = useState<string>("");
  const [selectedExcelId, setSelectedExcelId] = useState<string>("");
  const [isLoadingData, setIsLoadingData] = useState(false);

  const fetchAvailableData = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const [templatesData, mappingsData, excelData] = await Promise.all([
        ipc.templates.list<TemplatesListResponse>(),
        ipc.mappings.list<MappingsListResponse>(),
        ipc.excel.list<ExcelListResponse>(),
      ]);

      setAvailableTemplates(templatesData.templates || []);
      setAvailableMappings(mappingsData.mappings || []);
      setAvailableExcelFiles(excelData.excelFiles || []);
    } catch (err) {
      loggers.ui.error("Failed to fetch data", { error: err instanceof Error ? err.message : err });
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  // Fetch available templates and mappings on mount
  useEffect(() => {
    fetchAvailableData();
  }, [fetchAvailableData]);

  // Update available mappings when template changes
  useEffect(() => {
    if (uploadedTemplate?.id) {
      const compatibleMappings = availableMappings.filter(
        (m) => m.template.id === uploadedTemplate.id
      );
      if (compatibleMappings.length > 0) {
        setMappingMode("select");
      }
    }
  }, [uploadedTemplate, availableMappings]);

  const handleTemplateSelect = useCallback(
    async (templateId: string) => {
      setSelectedTemplateId(templateId);
      const template = availableTemplates.find((t) => t.id === templateId);
      if (template) {
        setUploadedTemplate(template);
        setTemplateName(template.name);
        setTemplateDescription(template.description || "");
      }
    },
    [availableTemplates]
  );

  const handleMappingSelect = useCallback(
    async (mappingId: string) => {
      setSelectedMappingId(mappingId);
      const mapping = availableMappings.find((m) => m.id === mappingId);
      if (mapping) {
        setCurrentMapping(mapping.mappingConfig as Record<string, string>);
        setCurrentMappingId(mapping.id);

        // Find full template data from available templates
        const fullTemplate = availableTemplates.find((t) => t.id === mapping.template.id);
        if (fullTemplate) {
          setUploadedTemplate(fullTemplate);
        }
      }
    },
    [availableMappings, availableTemplates]
  );

  const handleExcelSelect = useCallback(
    async (excelId: string) => {
      setSelectedExcelId(excelId);
      setIsUploading(true);

      try {
        const data = await ipc.excel.get<ExcelGetResponse>(excelId);

        setExcelData({
          id: excelId,
          filePath: data.filePath,
          fileName: data.name || data.originalName || '',
          columns: data.columns,
          rows: data.rows,
          rowCount: data.rowCount,
          headerRowNumber: data.headerRowNumber || 1,
        });
      } catch (err) {
        loggers.excel.error("Excel selection error", { error: err instanceof Error ? err.message : err });
        error("Failed to load Excel file");
      } finally {
        setIsUploading(false);
      }
    },
    [error]
  );

  const handleTemplateUpload = useCallback(async () => {
    if (!templateFile || !templateName) return;

    setIsUploading(true);

    try {
      // Convert file to IPC-compatible format
      const fileData = await fileToIpcData(templateFile);

      const data = await ipc.templates.upload<TemplateUploadResponse>({
        fileBuffer: fileData.buffer,
        fileName: fileData.name,
        name: templateName,
        description: templateDescription,
      });

      setUploadedTemplate(data.template);
      success("Template uploaded successfully!");
    } catch (err) {
      loggers.ui.error("Upload error", { error: err instanceof Error ? err.message : err });
      error(err instanceof Error ? err.message : "Failed to upload template");
    } finally {
      setIsUploading(false);
    }
  }, [templateFile, templateName, templateDescription, success, error]);

  const handleExcelUpload = useCallback(async () => {
    if (!excelFile) return;

    setIsUploading(true);

    try {
      // Convert file to IPC-compatible format
      const fileData = await fileToIpcData(excelFile);

      const data = await ipc.excel.parse<ExcelPreviewState>({
        fileBuffer: fileData.buffer,
        fileName: fileData.name,
        getPreview: true,
      });

      setExcelPreview(data);
      setShowHeaderSelection(true);
      setSelectedHeaderRow(1);
    } catch (err) {
      loggers.excel.error("Parse error", { error: err instanceof Error ? err.message : err });
      error(err instanceof Error ? err.message : "Failed to parse Excel file");
    } finally {
      setIsUploading(false);
    }
  }, [excelFile, error]);

  const handleConfirmHeaderRow = useCallback(async () => {
    if (!excelPreview || !excelFile) return;

    setIsUploading(true);

    try {
      // Convert file to IPC-compatible format
      const fileData = await fileToIpcData(excelFile);

      const data = await ipc.excel.parse<ExcelDataState & { id: string }>({
        fileBuffer: fileData.buffer,
        fileName: fileData.name,
        previewOnly: true,
        headerRowNumber: selectedHeaderRow,
        name: excelName || excelFile.name,
      });

      setExcelData({
        id: data.id,
        filePath: data.filePath,
        fileName: data.fileName,
        columns: data.columns,
        rows: data.rows,
        rowCount: data.rowCount,
        headerRowNumber: selectedHeaderRow,
      });
      setShowHeaderSelection(false);
      fetchAvailableData(); // Refresh available files
    } catch (err) {
      loggers.excel.error("Parse error", { error: err instanceof Error ? err.message : err });
      error(err instanceof Error ? err.message : "Failed to parse Excel file");
    } finally {
      setIsUploading(false);
    }
  }, [excelPreview, excelFile, selectedHeaderRow, excelName, fetchAvailableData, error]);

  return {
    // Upload states
    templateFile,
    setTemplateFile,
    excelFile,
    setExcelFile,
    templateName,
    setTemplateName,
    templateDescription,
    setTemplateDescription,
    excelName,
    setExcelName,
    isUploading,

    // Data states
    uploadedTemplate,
    setUploadedTemplate,
    excelData,
    setExcelData,
    currentMapping,
    setCurrentMapping,
    currentMappingId,
    setCurrentMappingId,
    currentTab,
    setCurrentTab,

    // Header row selection
    excelPreview,
    selectedHeaderRow,
    setSelectedHeaderRow,
    showHeaderSelection,

    // Selection modes
    templateMode,
    setTemplateMode,
    mappingMode,
    setMappingMode,
    excelMode,
    setExcelMode,

    // Available data
    availableTemplates,
    availableMappings,
    availableExcelFiles,
    selectedTemplateId,
    setSelectedTemplateId,
    selectedMappingId,
    setSelectedMappingId,
    selectedExcelId,
    setSelectedExcelId,
    isLoadingData,

    // Handlers
    handleTemplateSelect,
    handleMappingSelect,
    handleExcelSelect,
    handleTemplateUpload,
    handleExcelUpload,
    handleConfirmHeaderRow,
    fetchAvailableData,
  };
}
