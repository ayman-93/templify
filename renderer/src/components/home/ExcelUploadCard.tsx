import { useTranslation } from "react-i18next";
import { FileUpload } from "@/components/upload/FileUpload";
import { HeaderRowSelector } from "./HeaderRowSelector";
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
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Database, Upload, Loader2 } from "lucide-react";
import type { ExcelFileData } from "@shared/types";
import type { ExcelDataState, ExcelPreviewState } from "@/hooks/use-home-page-state";

interface ExcelUploadCardProps {
  // Mode
  excelMode: "upload" | "select";
  onModeChange: (mode: "upload" | "select") => void;
  onClearExcel: () => void;

  // Upload mode
  excelName: string;
  onExcelNameChange: (name: string) => void;
  excelFile: File | null;
  onFileSelect: (file: File | null) => void;
  onUpload: () => void;

  // Select mode
  availableExcelFiles: ExcelFileData[];
  selectedExcelId: string;
  onExcelSelect: (id: string) => void;

  // Header row selection
  showHeaderSelection: boolean;
  excelPreview: ExcelPreviewState | null;
  selectedHeaderRow: number;
  onHeaderRowSelect: (row: number) => void;
  onConfirmHeaderRow: () => void;

  // Success state
  excelData: ExcelDataState | null;

  // Shared
  isUploading: boolean;
  isLoadingData: boolean;
  onDeleteUploaded: () => void;
}

export function ExcelUploadCard({
  excelMode,
  onModeChange,
  onClearExcel,
  excelName,
  onExcelNameChange,
  excelFile,
  onFileSelect,
  onUpload,
  availableExcelFiles,
  selectedExcelId,
  onExcelSelect,
  showHeaderSelection,
  excelPreview,
  selectedHeaderRow,
  onHeaderRowSelect,
  onConfirmHeaderRow,
  excelData,
  isUploading,
  isLoadingData,
  onDeleteUploaded,
}: ExcelUploadCardProps) {
  const { t } = useTranslation();

  return (
    <Card variant="enhanced" hoverColor="cyan">
      <CardHeader>
        <CardTitle className="text-2xl flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 text-white text-sm font-bold">
            2
          </span>
          {t('excel.title')}
        </CardTitle>
        <CardDescription className="text-base">
          {t('excel.description')}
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
              onModeChange("upload");
              onClearExcel();
            }}
          >
            <Upload className="h-4 w-4 me-2" />
            {t('common.uploadNew')}
          </Button>
          <Button
            type="button"
            variant={excelMode === "select" ? "default" : "ghost"}
            size="sm"
            className="flex-1"
            onClick={() => onModeChange("select")}
            disabled={availableExcelFiles.length === 0}
          >
            <Database className="h-4 w-4 me-2" />
            {t('common.selectExisting')}
          </Button>
        </div>

        {excelMode === "upload" ? (
          <>
            <div>
              <Label htmlFor="excel-name" className="font-semibold">
                {t('excel.excelName')}
              </Label>
              <Input
                id="excel-name"
                placeholder={t('excel.excelNamePlaceholder')}
                value={excelName}
                onChange={(e) => onExcelNameChange(e.target.value)}
                className="mt-1"
              />
            </div>

            <FileUpload
              accept={{
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
                  [".xlsx"],
                "application/vnd.ms-excel": [".xls"],
              }}
              label={t('excel.excelDataFile')}
              description={t('excel.uploadExcel')}
              onFileSelect={onFileSelect}
              onFileRemove={() => {
                if (excelData) {
                  onDeleteUploaded();
                } else {
                  onFileSelect(null);
                }
              }}
              uploadedFile={excelFile}
              isUploading={isUploading}
            />

            {!excelData && (
              <Button
                onClick={onUpload}
                disabled={!excelFile || isUploading || showHeaderSelection}
                className="w-full bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white font-semibold shadow-lg"
              >
                {isUploading ? t('excel.loadingPreview') : t('excel.parseExcel')}
              </Button>
            )}
          </>
        ) : (
          <div>
            <Label htmlFor="excel-select" className="font-semibold">
              {t('excel.selectExcelFile')}
            </Label>
            <Select value={selectedExcelId} onValueChange={onExcelSelect}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder={t('excel.chooseExcel')} />
              </SelectTrigger>
              <SelectContent>
                {isLoadingData ? (
                  <div className="flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t('excel.loadingFiles')}</span>
                  </div>
                ) : availableExcelFiles.length === 0 ? (
                  <div className="p-4 text-sm text-muted-foreground text-center">
                    {t('excel.noExcelFiles')}
                  </div>
                ) : (
                  availableExcelFiles.map((excel) => (
                    <SelectItem key={excel.id} value={excel.id}>
                      {excel.name} ({excel.totalRows} {t('excel.rows')}, {excel.totalColumns}{" "}
                      {t('excel.columns')})
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        )}

        {showHeaderSelection && excelPreview && (
          <HeaderRowSelector
            excelPreview={excelPreview}
            selectedHeaderRow={selectedHeaderRow}
            onRowSelect={onHeaderRowSelect}
            onConfirm={onConfirmHeaderRow}
            isUploading={isUploading}
          />
        )}

        {excelData && !showHeaderSelection && (
          <div className="mt-4 p-4 bg-accent border border-accent rounded-lg">
            <p className="text-sm font-medium text-accent-foreground dark:text-foreground mb-2">
              {t('excel.excelParsedSuccess')}
            </p>
            <div className="text-xs text-muted-foreground space-y-1">
              <p>{t('excel.columns')}: {excelData.columns.length}</p>
              <p>{t('excel.rows')}: {excelData.rowCount}</p>
              <p>{t('excel.previewRows', { count: excelData.rows.length })}</p>
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {excelData.columns.slice(0, 5).map((col: string) => (
                <Badge key={col} variant="outline">
                  {col}
                </Badge>
              ))}
              {excelData.columns.length > 5 && (
                <Badge variant="outline">
                  {t('common.plusMore', { count: excelData.columns.length - 5 })}
                </Badge>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
