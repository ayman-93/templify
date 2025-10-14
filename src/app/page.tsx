"use client";

import { useState, useEffect } from "react";
import { FileUpload } from "@/components/upload/file-upload";
import { PlaceholderMapper } from "@/components/mapping/placeholder-mapper";
import { DocumentGenerator } from "@/components/generation/document-generator";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FileText,
  Table2,
  ArrowRight,
  Database,
  Upload,
  Loader2,
} from "lucide-react";
import type {
  TemplateData,
  ExcelFileData,
  MappingData,
  ExcelRow,
} from "@/shared/types";

// Types for Excel data state
interface ExcelDataState {
  filePath: string;
  fileName: string;
  columns: string[];
  rows: ExcelRow[];
  rowCount: number;
  headerRowNumber: number;
}

// Types for Excel preview state
interface ExcelPreviewState {
  previewRows?: Array<{
    rowNumber: number;
    cells: Array<string | number | boolean | null>;
  }>;
}

export default function Home() {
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
  const [currentMapping, setCurrentMapping] = useState<Record<string, string>>(
    {},
  );
  const [currentMappingId, setCurrentMappingId] = useState<string>("");
  const [currentTab, setCurrentTab] = useState("upload");

  // Header row selection state
  const [excelPreview, setExcelPreview] = useState<ExcelPreviewState | null>(null);
  const [selectedHeaderRow, setSelectedHeaderRow] = useState<number>(1);
  const [showHeaderSelection, setShowHeaderSelection] = useState(false);

  // Selection mode states
  const [templateMode, setTemplateMode] = useState<"upload" | "select">(
    "upload",
  );
  const [mappingMode, setMappingMode] = useState<"create" | "select">("create");
  const [excelMode, setExcelMode] = useState<"upload" | "select">("upload");
  const [availableTemplates, setAvailableTemplates] = useState<TemplateData[]>([]);
  const [availableMappings, setAvailableMappings] = useState<MappingData[]>([]);
  const [availableExcelFiles, setAvailableExcelFiles] = useState<ExcelFileData[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [selectedMappingId, setSelectedMappingId] = useState<string>("");
  const [selectedExcelId, setSelectedExcelId] = useState<string>("");
  const [isLoadingData, setIsLoadingData] = useState(false);

  // Fetch available templates and mappings on mount
  useEffect(() => {
    fetchAvailableData();
  }, []);

  // Update available mappings when template changes
  useEffect(() => {
    if (uploadedTemplate?.id) {
      const compatibleMappings = availableMappings.filter(
        (m) => m.template.id === uploadedTemplate.id,
      );
      if (compatibleMappings.length > 0) {
        setMappingMode("select");
      }
    }
  }, [uploadedTemplate, availableMappings]);

  const fetchAvailableData = async () => {
    setIsLoadingData(true);
    try {
      const [templatesRes, mappingsRes, excelRes] = await Promise.all([
        fetch("/api/templates"),
        fetch("/api/mappings"),
        fetch("/api/excel/list"),
      ]);

      if (templatesRes.ok) {
        const templatesData = await templatesRes.json();
        setAvailableTemplates(templatesData.templates || []);
      }

      if (mappingsRes.ok) {
        const mappingsData = await mappingsRes.json();
        setAvailableMappings(mappingsData.mappings || []);
      }

      if (excelRes.ok) {
        const excelData = await excelRes.json();
        setAvailableExcelFiles(excelData.excelFiles || []);
      }
    } catch (error) {
      console.error("Failed to fetch data:", error);
    } finally {
      setIsLoadingData(false);
    }
  };

  const handleTemplateSelect = async (templateId: string) => {
    setSelectedTemplateId(templateId);
    const template = availableTemplates.find((t) => t.id === templateId);
    if (template) {
      setUploadedTemplate(template);
      setTemplateName(template.name);
      setTemplateDescription(template.description || "");
    }
  };

  const handleMappingSelect = async (mappingId: string) => {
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
  };

  const handleExcelSelect = async (excelId: string) => {
    setSelectedExcelId(excelId);
    setIsUploading(true);

    try {
      const response = await fetch(`/api/excel/${excelId}`);
      const data = await response.json();

      if (response.ok) {
        setExcelData({
          filePath: data.filePath,
          fileName: data.name || data.originalName,
          columns: data.columns,
          rows: data.rows,
          rowCount: data.rowCount,
          headerRowNumber: data.headerRowNumber || 1,
        });
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (error) {
      console.error("Excel selection error:", error);
      alert("Failed to load Excel file");
    } finally {
      setIsUploading(false);
    }
  };

  const handleTemplateUpload = async () => {
    if (!templateFile || !templateName) return;

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", templateFile);
      formData.append("name", templateName);
      formData.append("description", templateDescription);

      const response = await fetch("/api/templates", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setUploadedTemplate(data.template);
        alert("Template uploaded successfully!");
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (error) {
      console.error("Upload error:", error);
      alert("Failed to upload template");
    } finally {
      setIsUploading(false);
    }
  };

  const handleExcelUpload = async () => {
    if (!excelFile) return;

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", excelFile);
      formData.append("getPreview", "true");

      const response = await fetch("/api/excel/parse", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setExcelPreview(data);
        setShowHeaderSelection(true);
        setSelectedHeaderRow(1);
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (error) {
      console.error("Parse error:", error);
      alert("Failed to parse Excel file");
    } finally {
      setIsUploading(false);
    }
  };

  const handleConfirmHeaderRow = async () => {
    if (!excelPreview) return;

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", excelFile!);
      formData.append("previewOnly", "true");
      formData.append("headerRowNumber", selectedHeaderRow.toString());
      formData.append("name", excelName || excelFile!.name);

      const response = await fetch("/api/excel/parse", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setExcelData({ ...data, headerRowNumber: selectedHeaderRow });
        setShowHeaderSelection(false);
        fetchAvailableData(); // Refresh available files
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (error) {
      console.error("Parse error:", error);
      alert("Failed to parse Excel file");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="relative overflow-hidden">
      {/* Decorative Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-50 dark:opacity-20">
        <div className="absolute -top-1/2 -right-1/2 w-full h-full bg-gradient-to-br from-purple-400/20 to-cyan-400/20 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-1/2 -left-1/2 w-full h-full bg-gradient-to-tr from-indigo-400/20 to-purple-400/20 rounded-full blur-3xl"></div>
      </div>

      <div className="container mx-auto py-12 px-4 relative z-10">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-6xl md:text-7xl font-bold mb-4 gradient-text">
            Templify
          </h1>
          <p className="text-xl md:text-2xl text-foreground/80 font-medium">
            Automated Document Generation & Notification System
          </p>
          <div className="flex justify-center mt-6 gap-2">
            <span className="px-4 py-2 bg-gradient-to-r from-purple-500 to-indigo-500 text-white rounded-full text-sm font-medium shadow-lg">
              ⚡ Fast
            </span>
            <span className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-500 text-white rounded-full text-sm font-medium shadow-lg">
              🚀 Powerful
            </span>
            <span className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-green-500 text-white rounded-full text-sm font-medium shadow-lg">
              ✨ Simple
            </span>
          </div>
        </div>

        {/* Main Content */}
        <div className="max-w-6xl mx-auto">
          <Tabs
            value={currentTab}
            onValueChange={setCurrentTab}
            className="space-y-6"
          >
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="upload">
                <FileText className="h-4 w-4 mr-2" />
                Upload Files
              </TabsTrigger>
              <TabsTrigger
                value="mapping"
                disabled={!uploadedTemplate || !excelData}
              >
                <Table2 className="h-4 w-4 mr-2" />
                Map Data
              </TabsTrigger>
              <TabsTrigger
                value="generate"
                disabled={
                  !currentMapping || Object.keys(currentMapping).length === 0
                }
              >
                <ArrowRight className="h-4 w-4 mr-2" />
                Generate
              </TabsTrigger>
            </TabsList>

            {/* Upload Tab */}
            <TabsContent value="upload" className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                {/* Template Upload/Selection */}
                <Card className="border-2 border-border shadow-xl transition-all duration-300 hover:shadow-2xl hover:shadow-purple-500/20 hover:-translate-y-0.5">
                  <CardHeader>
                    <CardTitle className="text-2xl flex items-center gap-2">
                      <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-sm font-bold">
                        1
                      </span>
                      Template
                    </CardTitle>
                    <CardDescription className="text-base">
                      Upload new template or select from existing
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Mode Toggle */}
                    <div className="flex gap-2 p-1 bg-muted rounded-lg">
                      <Button
                        type="button"
                        variant={
                          templateMode === "upload" ? "default" : "ghost"
                        }
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          setTemplateMode("upload");
                          setUploadedTemplate(null);
                          setSelectedTemplateId("");
                        }}
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        Upload New
                      </Button>
                      <Button
                        type="button"
                        variant={
                          templateMode === "select" ? "default" : "ghost"
                        }
                        size="sm"
                        className="flex-1"
                        onClick={() => setTemplateMode("select")}
                        disabled={availableTemplates.length === 0}
                      >
                        <Database className="h-4 w-4 mr-2" />
                        Select Existing
                      </Button>
                    </div>

                    {templateMode === "upload" ? (
                      <>
                        <div>
                          <Label
                            htmlFor="template-name"
                            className="font-semibold"
                          >
                            Template Name *
                          </Label>
                          <Input
                            id="template-name"
                            placeholder="e.g., Invoice Template"
                            value={templateName}
                            onChange={(e) => setTemplateName(e.target.value)}
                            className="mt-1"
                          />
                        </div>

                        <div>
                          <Label
                            htmlFor="template-description"
                            className="font-semibold"
                          >
                            Description
                          </Label>
                          <Input
                            id="template-description"
                            placeholder="Optional description"
                            value={templateDescription}
                            onChange={(e) =>
                              setTemplateDescription(e.target.value)
                            }
                            className="mt-1"
                          />
                        </div>

                        <FileUpload
                          accept={{
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
                              [".docx"],
                          }}
                          label="Document Template"
                          description="Upload .docx file with {placeholder} syntax"
                          onFileSelect={setTemplateFile}
                          onFileRemove={() => setTemplateFile(null)}
                          uploadedFile={templateFile}
                          isUploading={isUploading}
                        />

                        <Button
                          onClick={handleTemplateUpload}
                          disabled={
                            !templateFile || !templateName || isUploading
                          }
                          className="w-full bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-semibold shadow-lg"
                        >
                          {isUploading ? "Uploading..." : "Upload Template"}
                        </Button>
                      </>
                    ) : (
                      <>
                        <div>
                          <Label className="font-semibold">
                            Select Template *
                          </Label>
                          <Select
                            value={selectedTemplateId}
                            onValueChange={handleTemplateSelect}
                          >
                            <SelectTrigger className="mt-1">
                              <SelectValue placeholder="Choose a template..." />
                            </SelectTrigger>
                            <SelectContent>
                              {isLoadingData ? (
                                <div className="flex items-center justify-center p-4">
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                </div>
                              ) : availableTemplates.length === 0 ? (
                                <div className="p-4 text-sm text-muted-foreground text-center">
                                  No templates available
                                </div>
                              ) : (
                                availableTemplates.map((template) => (
                                  <SelectItem
                                    key={template.id}
                                    value={template.id}
                                  >
                                    {template.name} (
                                    {template.placeholders.length} placeholders)
                                  </SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                        </div>

                        {uploadedTemplate && (
                          <div className="p-4 bg-accent border border-accent rounded-lg space-y-2">
                            <div className="flex items-center gap-2 text-accent-foreground dark:text-foreground font-semibold">
                              <FileText className="h-4 w-4" />
                              {uploadedTemplate.name}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {uploadedTemplate.placeholders.length}{" "}
                              placeholders detected
                            </p>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {uploadedTemplate.placeholders
                                .slice(0, 5)
                                .map((p: string) => (
                                  <Badge
                                    key={p}
                                    variant="secondary"
                                    className="text-xs"
                                  >
                                    {"{" + p + "}"}
                                  </Badge>
                                ))}
                              {uploadedTemplate.placeholders.length > 5 && (
                                <Badge variant="secondary" className="text-xs">
                                  +{uploadedTemplate.placeholders.length - 5}{" "}
                                  more
                                </Badge>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* Excel Upload */}
                <Card className="border-2 border-border shadow-xl transition-all duration-300 hover:shadow-2xl hover:shadow-cyan-500/20 hover:-translate-y-0.5">
                  <CardHeader>
                    <CardTitle className="text-2xl flex items-center gap-2">
                      <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-sm font-bold">
                        2
                      </span>
                      Upload Data
                    </CardTitle>
                    <CardDescription className="text-base">
                      Upload your Excel file with the data to populate the
                      template
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Mode Toggle */}
                    <div className="flex gap-2 p-1 bg-muted rounded-lg">
                      <Button
                        type="button"
                        variant={excelMode === "upload" ? "default" : "ghost"}
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          setExcelMode("upload");
                          setExcelData(null);
                          setSelectedExcelId("");
                        }}
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        Upload New
                      </Button>
                      <Button
                        type="button"
                        variant={excelMode === "select" ? "default" : "ghost"}
                        size="sm"
                        className="flex-1"
                        onClick={() => setExcelMode("select")}
                        disabled={availableExcelFiles.length === 0}
                      >
                        <Database className="h-4 w-4 mr-2" />
                        Select Existing
                      </Button>
                    </div>

                    {excelMode === "upload" ? (
                      <>
                        <div>
                          <Label
                            htmlFor="excel-name"
                            className="font-semibold"
                          >
                            Excel Name
                          </Label>
                          <Input
                            id="excel-name"
                            placeholder="e.g., Students Data 2024 (optional)"
                            value={excelName}
                            onChange={(e) => setExcelName(e.target.value)}
                            className="mt-1"
                          />
                        </div>

                        <FileUpload
                          accept={{
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
                              [".xlsx"],
                            "application/vnd.ms-excel": [".xls"],
                          }}
                          label="Excel Data File"
                          description="Upload .xlsx or .xls file"
                          onFileSelect={setExcelFile}
                          onFileRemove={() => setExcelFile(null)}
                          uploadedFile={excelFile}
                          isUploading={isUploading}
                        />

                        <Button
                          onClick={handleExcelUpload}
                          disabled={
                            !excelFile || isUploading || showHeaderSelection
                          }
                          className="w-full bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white font-semibold shadow-lg"
                        >
                          {isUploading ? "Loading Preview..." : "Parse Excel File"}
                        </Button>
                      </>
                    ) : (
                      <div>
                        <Label htmlFor="excel-select" className="font-semibold">
                          Select Excel File
                        </Label>
                        <Select
                          value={selectedExcelId}
                          onValueChange={handleExcelSelect}
                        >
                          <SelectTrigger className="mt-1">
                            <SelectValue placeholder="Choose an Excel file..." />
                          </SelectTrigger>
                          <SelectContent>
                            {isLoadingData ? (
                              <div className="flex items-center justify-center p-4">
                                <Loader2 className="h-4 w-4 animate-spin" />
                              </div>
                            ) : availableExcelFiles.length === 0 ? (
                              <div className="p-4 text-sm text-muted-foreground text-center">
                                No Excel files available
                              </div>
                            ) : (
                              availableExcelFiles.map((excel) => (
                                <SelectItem key={excel.id} value={excel.id}>
                                  {excel.name} ({excel.totalRows} rows, {excel.totalColumns} columns)
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {showHeaderSelection && excelPreview && (
                      <div className="mt-4 p-4 bg-muted border-2 border-border rounded-lg">
                        <div className="mb-3">
                          <p className="text-sm font-bold mb-1">
                            Select Header Row
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Click on the row that contains your column names
                          </p>
                        </div>

                        <div className="overflow-x-auto max-h-96 overflow-y-auto border border-border rounded">
                          <table className="w-full text-xs">
                            <tbody>
                              {excelPreview.previewRows?.map((row) => (
                                <tr
                                  key={row.rowNumber}
                                  onClick={() =>
                                    setSelectedHeaderRow(row.rowNumber)
                                  }
                                  className={`cursor-pointer transition-colors border-b border-border ${
                                    selectedHeaderRow === row.rowNumber
                                      ? "bg-accent font-semibold"
                                      : "hover:bg-muted"
                                  }`}
                                >
                                  <td className="px-2 py-1.5 font-mono bg-muted sticky left-0">
                                    {row.rowNumber}
                                  </td>
                                  {row.cells
                                    .slice(0, 10)
                                    .map((cell, idx: number) => (
                                      <td
                                        key={idx}
                                        className="px-2 py-1.5 whitespace-nowrap"
                                      >
                                        {cell || (
                                          <span className="text-muted-foreground">
                                            -
                                          </span>
                                        )}
                                      </td>
                                    ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <Button
                          onClick={handleConfirmHeaderRow}
                          disabled={isUploading}
                          className="w-full mt-3 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-semibold shadow-lg"
                        >
                          {isUploading
                            ? "Parsing..."
                            : `Confirm Header Row ${selectedHeaderRow}`}
                        </Button>
                      </div>
                    )}

                    {excelData && !showHeaderSelection && (
                      <div className="mt-4 p-4 bg-accent border border-accent rounded-lg">
                        <p className="text-sm font-medium text-accent-foreground dark:text-foreground mb-2">
                          Excel File Parsed Successfully!
                        </p>
                        <div className="text-xs text-muted-foreground space-y-1">
                          <p>Columns: {excelData.columns.length}</p>
                          <p>Rows: {excelData.rowCount}</p>
                          <p>Preview: {excelData.rows.length} rows shown</p>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {excelData.columns.slice(0, 5).map((col: string) => (
                            <Badge key={col} variant="outline">
                              {col}
                            </Badge>
                          ))}
                          {excelData.columns.length > 5 && (
                            <Badge variant="outline">
                              +{excelData.columns.length - 5} more
                            </Badge>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {uploadedTemplate && excelData && (
                <div className="text-center p-8 bg-gradient-to-r from-accent/50 to-accent rounded-2xl border-2 border-accent shadow-xl">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-r from-emerald-500 to-green-500 mb-4">
                    <svg
                      className="w-8 h-8 text-white"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={3}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </div>
                  <p className="text-accent-foreground dark:text-foreground font-bold text-xl mb-2">
                    Files uploaded successfully!
                  </p>
                  <p className="text-muted-foreground mb-4">
                    You can now proceed to map the data.
                  </p>
                  <Button
                    onClick={() => setCurrentTab("mapping")}
                    className="bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600 text-white font-semibold shadow-lg px-8 py-6 text-lg"
                  >
                    Continue to Mapping →
                  </Button>
                </div>
              )}
            </TabsContent>

            {/* Mapping Tab */}
            <TabsContent value="mapping" className="space-y-6">
              {uploadedTemplate && excelData ? (
                <>
                  {/* Mapping Mode Selection */}
                  <Card className="border-2 border-border">
                    <CardHeader>
                      <CardTitle className="text-xl">
                        Mapping Configuration
                      </CardTitle>
                      <CardDescription>
                        Create a new mapping or select from existing compatible
                        mappings
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Mode Toggle */}
                      <div className="flex gap-2 p-1 bg-muted rounded-lg">
                        <Button
                          type="button"
                          variant={
                            mappingMode === "create" ? "default" : "ghost"
                          }
                          size="sm"
                          className="flex-1"
                          onClick={() => {
                            setMappingMode("create");
                            setCurrentMapping({});
                            setCurrentMappingId("");
                            setSelectedMappingId("");
                          }}
                        >
                          <Upload className="h-4 w-4 mr-2" />
                          Create New
                        </Button>
                        <Button
                          type="button"
                          variant={
                            mappingMode === "select" ? "default" : "ghost"
                          }
                          size="sm"
                          className="flex-1"
                          onClick={() => setMappingMode("select")}
                          disabled={
                            availableMappings.filter(
                              (m) => m.template.id === uploadedTemplate.id,
                            ).length === 0
                          }
                        >
                          <Database className="h-4 w-4 mr-2" />
                          Select Existing
                        </Button>
                      </div>

                      {mappingMode === "select" && (
                        <div>
                          <Label className="font-semibold">
                            Select Mapping *
                          </Label>
                          <Select
                            value={selectedMappingId}
                            onValueChange={handleMappingSelect}
                          >
                            <SelectTrigger className="mt-1">
                              <SelectValue placeholder="Choose a mapping..." />
                            </SelectTrigger>
                            <SelectContent>
                              {availableMappings
                                .filter(
                                  (m) => m.template.id === uploadedTemplate.id,
                                )
                                .map((mapping) => (
                                  <SelectItem
                                    key={mapping.id}
                                    value={mapping.id}
                                  >
                                    {mapping.name} (
                                    {Object.keys(mapping.mappingConfig).length}{" "}
                                    mappings)
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>

                          {currentMappingId && (
                            <div className="mt-4 p-4 bg-accent border border-accent rounded-lg">
                              <p className="text-sm font-semibold text-accent-foreground dark:text-foreground mb-2">
                                Mapping loaded successfully!
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {Object.keys(currentMapping).length}{" "}
                                placeholders mapped
                              </p>
                              <Button
                                onClick={() => setCurrentTab("generate")}
                                className="mt-3 w-full bg-gradient-to-r from-emerald-500 to-green-500"
                              >
                                Continue to Generate →
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {mappingMode === "create" && (
                    <PlaceholderMapper
                      placeholders={uploadedTemplate.placeholders}
                      excelColumns={excelData.columns}
                      templateId={uploadedTemplate.id}
                      previewData={excelData.rows[0]}
                      onMappingComplete={(mapping, mappingId) => {
                        setCurrentMapping(mapping);
                        if (mappingId) {
                          setCurrentMappingId(mappingId);
                        }
                        setCurrentTab("generate");
                      }}
                    />
                  )}
                </>
              ) : null}
            </TabsContent>

            {/* Generate Tab */}
            <TabsContent value="generate">
              {uploadedTemplate && excelData && currentMapping && (
                <DocumentGenerator
                  templateId={uploadedTemplate.id}
                  templateName={uploadedTemplate.name}
                  mappingId={currentMappingId}
                  mappingName="Current Mapping"
                  excelFilePath={excelData.filePath}
                  excelRowCount={excelData.rowCount}
                  headerRowNumber={excelData.headerRowNumber || 1}
                  placeholders={uploadedTemplate.placeholders}
                  mapping={currentMapping}
                />
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
