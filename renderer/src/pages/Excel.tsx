import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, FileSpreadsheet, Upload } from "lucide-react";
import { useExcelFiles } from "@/hooks/use-excel-files";
import { ExcelFileCard, ExcelPreviewDialog } from "@/components/excel";

export default function ExcelPage() {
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
          <Link to="/">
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
              <Link to="/">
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
              <ExcelFileCard
                key={file.id}
                file={file}
                onView={handleViewExcel}
                onDelete={handleDelete}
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
