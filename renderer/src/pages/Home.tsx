import { useTranslation } from "react-i18next";
import { useHomePageState } from "@/hooks/use-home-page-state";
import {
  TemplateUploadCard,
  ExcelUploadCard,
  MappingSelector,
} from "@/components/home";
import { DocumentGenerator } from "@/components/generation/DocumentGenerator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { ipc } from "@/lib/ipc";
import { loggers } from "@shared/utils/logger";

export default function Home() {
  const { t } = useTranslation();
  const state = useHomePageState();

  const handleDeleteTemplate = async () => {
    if (state.uploadedTemplate?.id) {
      try {
        await ipc.templates.delete(state.uploadedTemplate.id);
        state.fetchAvailableData();
      } catch (err) {
        loggers.ui.error("Failed to delete template", { error: err instanceof Error ? err.message : err });
      }
    }
    state.setUploadedTemplate(null);
    state.setTemplateFile(null);
  };

  const handleDeleteExcel = async () => {
    if (state.excelData?.id) {
      try {
        await ipc.excel.delete(state.excelData.id);
        state.fetchAvailableData();
      } catch (err) {
        loggers.ui.error("Failed to delete Excel file", { error: err instanceof Error ? err.message : err });
      }
    }
    state.setExcelData(null);
    state.setExcelFile(null);
  };

  return (
    <div>
      <div className="container mx-auto py-12 px-4">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-6xl md:text-7xl font-bold mb-4 gradient-text">
            {t('app.title')}
          </h1>
          <p className="text-xl md:text-2xl text-foreground/80 font-medium">
            {t('app.subtitle')}
          </p>
          <div className="flex justify-center mt-6 gap-2">
            <span className="px-4 py-2 bg-gradient-to-r from-purple-500 to-indigo-500 text-white rounded-full text-sm font-medium shadow-lg">
              {t('common.fast')}
            </span>
            <span className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-500 text-white rounded-full text-sm font-medium shadow-lg">
              {t('common.powerful')}
            </span>
            <span className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-green-500 text-white rounded-full text-sm font-medium shadow-lg">
              {t('common.simple')}
            </span>
          </div>
        </div>

        {/* Main Content */}
        <div className="max-w-6xl mx-auto">
          <Tabs
            value={state.currentTab}
            onValueChange={state.setCurrentTab}
            className="space-y-6"
          >
            <TabsList className="grid w-full grid-cols-3 h-auto p-1">
              <TabsTrigger value="upload" className="flex items-center gap-2 py-3">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-accent0/20 text-accent0 text-xs font-bold">
                  {state.uploadedTemplate && state.excelData ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    "1"
                  )}
                </span>
                <span className="hidden sm:inline">{t('home.uploadFiles')}</span>
              </TabsTrigger>
              <TabsTrigger
                value="mapping"
                disabled={!state.uploadedTemplate || !state.excelData}
                className="flex items-center gap-2 py-3"
              >
                <span className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                  state.currentMapping && Object.keys(state.currentMapping).length > 0
                    ? "bg-accent0/20 text-accent0"
                    : !state.uploadedTemplate || !state.excelData
                    ? "bg-muted text-muted-foreground"
                    : "bg-accent0/20 text-accent0"
                }`}>
                  {state.currentMapping && Object.keys(state.currentMapping).length > 0 ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    "2"
                  )}
                </span>
                <span className="hidden sm:inline">{t('home.mapData')}</span>
              </TabsTrigger>
              <TabsTrigger
                value="generate"
                disabled={
                  !state.currentMapping ||
                  Object.keys(state.currentMapping).length === 0
                }
                className="flex items-center gap-2 py-3"
              >
                <span className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                  !state.currentMapping || Object.keys(state.currentMapping).length === 0
                    ? "bg-muted text-muted-foreground"
                    : "bg-accent0/20 text-accent0"
                }`}>
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="hidden sm:inline">{t('home.generate')}</span>
              </TabsTrigger>
            </TabsList>

            {/* Upload Tab */}
            <TabsContent value="upload" className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <TemplateUploadCard
                  templateMode={state.templateMode}
                  onModeChange={state.setTemplateMode}
                  onClearTemplate={() => {
                    state.setUploadedTemplate(null);
                    state.setSelectedTemplateId("");
                  }}
                  templateName={state.templateName}
                  onTemplateNameChange={state.setTemplateName}
                  templateDescription={state.templateDescription}
                  onTemplateDescriptionChange={state.setTemplateDescription}
                  templateFile={state.templateFile}
                  onFileSelect={state.setTemplateFile}
                  onUpload={state.handleTemplateUpload}
                  availableTemplates={state.availableTemplates}
                  selectedTemplateId={state.selectedTemplateId}
                  onTemplateSelect={state.handleTemplateSelect}
                  uploadedTemplate={state.uploadedTemplate}
                  isUploading={state.isUploadingTemplate}
                  isLoadingData={state.isLoadingData}
                  onDeleteUploaded={handleDeleteTemplate}
                />

                <ExcelUploadCard
                  excelMode={state.excelMode}
                  onModeChange={state.setExcelMode}
                  onClearExcel={() => {
                    state.setExcelData(null);
                    state.setSelectedExcelId("");
                  }}
                  excelName={state.excelName}
                  onExcelNameChange={state.setExcelName}
                  excelFile={state.excelFile}
                  onFileSelect={state.setExcelFile}
                  onUpload={state.handleExcelUpload}
                  availableExcelFiles={state.availableExcelFiles}
                  selectedExcelId={state.selectedExcelId}
                  onExcelSelect={state.handleExcelSelect}
                  showHeaderSelection={state.showHeaderSelection}
                  excelPreview={state.excelPreview}
                  selectedHeaderRow={state.selectedHeaderRow}
                  onHeaderRowSelect={state.setSelectedHeaderRow}
                  onConfirmHeaderRow={state.handleConfirmHeaderRow}
                  excelData={state.excelData}
                  isUploading={state.isUploadingExcel}
                  isLoadingData={state.isLoadingData}
                  onDeleteUploaded={handleDeleteExcel}
                />
              </div>

              {state.uploadedTemplate && state.excelData && (
                <div className="text-center p-6 bg-accent rounded-xl border border-accent">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-success mb-3">
                    <CheckCircle2 className="w-6 h-6 text-success-foreground" />
                  </div>
                  <p className="text-accent-foreground dark:text-foreground font-semibold text-lg mb-1">
                    {t('home.filesUploadedSuccess')}
                  </p>
                  <p className="text-muted-foreground text-sm mb-4">
                    {t('home.proceedToMapping')}
                  </p>
                  <Button
                    onClick={() => state.setCurrentTab("mapping")}
                    size="lg"
                    className="bg-success hover:bg-success/90 text-success-foreground font-medium"
                  >
                    {t('home.continueToMapping')}
                    <ArrowRight className="ms-2 h-4 w-4" />
                  </Button>
                </div>
              )}
            </TabsContent>

            {/* Mapping Tab */}
            <TabsContent value="mapping" className="space-y-6">
              {state.uploadedTemplate && state.excelData && (
                <MappingSelector
                  uploadedTemplate={state.uploadedTemplate}
                  excelData={state.excelData}
                  mappingMode={state.mappingMode}
                  onModeChange={(mode) => {
                    state.setMappingMode(mode);
                    if (mode === "create") {
                      state.setCurrentMapping({});
                      state.setCurrentMappingId("");
                      state.setSelectedMappingId("");
                      state.setCurrentEmailColumn("");
                      state.setCurrentPhoneColumn("");
                    }
                  }}
                  availableMappings={state.availableMappings}
                  selectedMappingId={state.selectedMappingId}
                  onMappingSelect={state.handleMappingSelect}
                  currentMapping={state.currentMapping}
                  currentMappingId={state.currentMappingId}
                  currentEmailColumn={state.currentEmailColumn}
                  currentPhoneColumn={state.currentPhoneColumn}
                  onMappingComplete={(mapping, mappingId, emailColumn, phoneColumn) => {
                    state.setCurrentMapping(mapping);
                    if (mappingId) {
                      state.setCurrentMappingId(mappingId);
                    }
                    state.setCurrentEmailColumn(emailColumn || "");
                    state.setCurrentPhoneColumn(phoneColumn || "");
                    state.setCurrentTab("generate");
                  }}
                  onNavigateToGenerate={() => state.setCurrentTab("generate")}
                />
              )}
            </TabsContent>

            {/* Generate Tab */}
            <TabsContent value="generate">
              {state.uploadedTemplate && state.excelData && state.currentMapping && (
                <DocumentGenerator
                  templateId={state.uploadedTemplate.id}
                  templateName={state.uploadedTemplate.name}
                  mappingId={state.currentMappingId}
                  mappingName={t('mapping.title')}
                  excelFileId={state.excelData.id}
                  excelRowCount={state.excelData.rowCount}
                  headerRowNumber={state.excelData.headerRowNumber || 1}
                  placeholders={state.uploadedTemplate.placeholders}
                  mapping={state.currentMapping}
                  emailColumn={state.currentEmailColumn}
                  phoneColumn={state.currentPhoneColumn}
                />
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
