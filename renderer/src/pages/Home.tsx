import { useHomePageState } from "@/hooks/use-home-page-state";
import {
  TemplateUploadCard,
  ExcelUploadCard,
  MappingSelector,
} from "@/components/home";
import { DocumentGenerator } from "@/components/generation/document-generator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { FileText, Table2, ArrowRight } from "lucide-react";

export default function Home() {
  const state = useHomePageState();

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
              Fast
            </span>
            <span className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-500 text-white rounded-full text-sm font-medium shadow-lg">
              Powerful
            </span>
            <span className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-green-500 text-white rounded-full text-sm font-medium shadow-lg">
              Simple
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
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="upload">
                <FileText className="h-4 w-4 mr-2" />
                Upload Files
              </TabsTrigger>
              <TabsTrigger
                value="mapping"
                disabled={!state.uploadedTemplate || !state.excelData}
              >
                <Table2 className="h-4 w-4 mr-2" />
                Map Data
              </TabsTrigger>
              <TabsTrigger
                value="generate"
                disabled={
                  !state.currentMapping ||
                  Object.keys(state.currentMapping).length === 0
                }
              >
                <ArrowRight className="h-4 w-4 mr-2" />
                Generate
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
                  isUploading={state.isUploading}
                  isLoadingData={state.isLoadingData}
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
                  isUploading={state.isUploading}
                  isLoadingData={state.isLoadingData}
                />
              </div>

              {state.uploadedTemplate && state.excelData && (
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
                    onClick={() => state.setCurrentTab("mapping")}
                    className="bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600 text-white font-semibold shadow-lg px-8 py-6 text-lg"
                  >
                    Continue to Mapping →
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
                    }
                  }}
                  availableMappings={state.availableMappings}
                  selectedMappingId={state.selectedMappingId}
                  onMappingSelect={state.handleMappingSelect}
                  currentMapping={state.currentMapping}
                  currentMappingId={state.currentMappingId}
                  onMappingComplete={(mapping, mappingId) => {
                    state.setCurrentMapping(mapping);
                    if (mappingId) {
                      state.setCurrentMappingId(mappingId);
                    }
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
                  mappingName="Current Mapping"
                  excelFileId={state.excelData.id}
                  excelRowCount={state.excelData.rowCount}
                  headerRowNumber={state.excelData.headerRowNumber || 1}
                  placeholders={state.uploadedTemplate.placeholders}
                  mapping={state.currentMapping}
                />
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
