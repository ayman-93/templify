import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/search-input";
import { FileSpreadsheet } from "lucide-react";
import { useExcelFiles, type ExcelFile } from "@/hooks/use-excel-files";
import { ExcelFileCard, ExcelPreviewDialog } from "@/components/excel";
import { useQuickApplyStore } from "@/store/quick-apply.store";

export default function ExcelPage() {
  const { t } = useTranslation();
  const {
    filteredFiles,
    loading,
    searchQuery,
    setSearchQuery,
    previewDialogOpen,
    setPreviewDialogOpen,
    previewData,
    loadingPreview,
    handleDelete,
    handleViewExcel,
    formatFileSize,
    formatDate,
  } = useExcelFiles();

  const { setExcel } = useQuickApplyStore();

  const handleSelectExcel = (file: ExcelFile) => {
    setExcel({
      id: file.id,
      name: file.name,
      columns: file.columns,
      rowCount: file.totalRows,
      headerRowNumber: file.headerRowNumber,
    });
  };

  return (
    <div className="py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">{t('excel.title')}</h1>
          <p className="text-muted-foreground mt-1">
            {t('excel.manageFiles')}
          </p>
        </div>

        {/* Search */}
        <div className="mb-6">
          <SearchInput
            placeholder={t('excel.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="text-muted-foreground mt-4">{t('excel.loading')}</p>
          </div>
        ) : filteredFiles.length === 0 ? (
          /* Empty State */
          <Card className="text-center py-12">
            <FileSpreadsheet className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">
              {searchQuery
                ? t('excel.noFilesFound')
                : t('excel.noFilesYet')}
            </h3>
            <p className="text-muted-foreground">
              {searchQuery
                ? t('common.adjustSearch')
                : t('excel.uploadFirst')}
            </p>
          </Card>
        ) : (
          /* Excel Files Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredFiles.map((file) => (
              <ExcelFileCard
                key={file.id}
                file={file}
                onView={handleViewExcel}
                onDelete={handleDelete}
                onSelect={handleSelectExcel}
                formatFileSize={formatFileSize}
                formatDate={formatDate}
              />
            ))}
          </div>
        )}

        {/* Excel Preview Dialog */}
        <ExcelPreviewDialog
          open={previewDialogOpen}
          onOpenChange={setPreviewDialogOpen}
          previewData={previewData}
          loading={loadingPreview}
          formatFileSize={formatFileSize}
        />
      </div>
    </div>
  );
}
