'use client';

import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuickApplyStore, type CompatibilityIssue } from '@/store/quick-apply.store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  X,
  ChevronDown,
  FileText,
  Table2,
  FileSpreadsheet,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { SelectionCard } from './SelectionCard';
import { CompatibilityStatus } from './CompatibilityStatus';

// ============================================================================
// Constants
// ============================================================================

// Only show panel on library pages
const VISIBLE_PATHS = ['/templates', '/mappings', '/excel'];

// ============================================================================
// Component
// ============================================================================

export function QuickApplyPanel() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  const {
    selectedTemplate,
    selectedMapping,
    selectedExcel,
    isPanelOpen,
    isPanelMinimized,
    clearTemplate,
    clearMapping,
    clearExcel,
    clearAll,
    minimizePanel,
    expandPanel,
    closePanel,
  } = useQuickApplyStore();

  // Compute derived values with useMemo to avoid infinite loops
  const hasSelections = selectedTemplate !== null || selectedMapping !== null || selectedExcel !== null;

  const { issues, missingColumns, isReady } = useMemo(() => {
    const issuesList: CompatibilityIssue[] = [];
    let missing: string[] = [];

    // Check template-mapping compatibility
    if (selectedTemplate && selectedMapping) {
      if (selectedMapping.templateId !== selectedTemplate.id) {
        issuesList.push({
          type: 'template_mismatch',
          message: 'quickApply.templateMismatch',
          severity: 'error',
        });
      }
    }

    // Check Excel columns vs mapping requirements
    if (selectedExcel && selectedMapping) {
      const requiredColumns = Object.values(selectedMapping.mappingConfig);
      missing = requiredColumns.filter((col) => !selectedExcel.columns.includes(col));
      if (missing.length > 0) {
        issuesList.push({
          type: 'missing_columns',
          message: 'quickApply.missingColumns',
          severity: 'warning',
        });
      }
    }

    // Determine if ready
    const hasAll = selectedTemplate !== null && selectedMapping !== null && selectedExcel !== null;
    const hasErrors = issuesList.some((i) => i.severity === 'error');
    const ready = hasAll && !hasErrors;

    return { issues: issuesList, missingColumns: missing, isReady: ready };
  }, [selectedTemplate, selectedMapping, selectedExcel]);

  // Only show on library pages
  const shouldShow = VISIBLE_PATHS.includes(location.pathname);
  if (!shouldShow) return null;

  // Don't render if no selections and panel is closed
  if (!hasSelections && !isPanelOpen) return null;

  const handleGenerate = () => {
    if (!isReady) return;

    // Navigate to home with quick-apply mode
    navigate('/?quickApply=true&step=generate');
  };

  const handleClose = () => {
    clearAll();
    closePanel();
  };

  const selectionCount = [selectedTemplate, selectedMapping, selectedExcel].filter(Boolean).length;

  return (
    <div
      className={cn(
        'fixed end-4 bottom-4 z-40 transition-all duration-300',
        isPanelMinimized ? 'w-auto' : 'w-80'
      )}
    >
      {isPanelMinimized ? (
        // Minimized view - just a badge button
        <Button onClick={expandPanel} className="rounded-full shadow-lg" size="lg">
          <Sparkles className="h-4 w-4 me-2" />
          {t('quickApply.selections', { count: selectionCount })}
        </Button>
      ) : (
        // Full panel
        <Card className="shadow-xl border-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                {t('quickApply.title')}
              </CardTitle>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={minimizePanel}
                  title={t('common.minimize')}
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={handleClose}
                  title={t('common.close')}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Template Selection */}
            <SelectionCard
              icon={FileText}
              label={t('quickApply.template')}
              selected={selectedTemplate}
              displayName={selectedTemplate?.name}
              subtitle={
                selectedTemplate
                  ? t('quickApply.placeholderCount', { count: selectedTemplate.placeholders.length })
                  : undefined
              }
              onClear={clearTemplate}
            />

            {/* Mapping Selection */}
            <SelectionCard
              icon={Table2}
              label={t('quickApply.mapping')}
              selected={selectedMapping}
              displayName={selectedMapping?.name}
              subtitle={selectedMapping?.templateName}
              onClear={clearMapping}
            />

            {/* Excel Selection */}
            <SelectionCard
              icon={FileSpreadsheet}
              label={t('quickApply.excelFile')}
              selected={selectedExcel}
              displayName={selectedExcel?.name}
              subtitle={
                selectedExcel ? t('quickApply.rowCount', { count: selectedExcel.rowCount }) : undefined
              }
              onClear={clearExcel}
            />

            {/* Compatibility Status */}
            <CompatibilityStatus
              issues={issues}
              missingColumns={missingColumns}
              isReady={isReady}
              hasSelections={hasSelections}
            />

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={clearAll}
                disabled={!hasSelections}
              >
                {t('quickApply.clearAll')}
              </Button>
              <Button size="sm" className="flex-1" onClick={handleGenerate} disabled={!isReady}>
                <Sparkles className="h-4 w-4 me-1" />
                {t('quickApply.generate')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
