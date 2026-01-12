/**
 * Generation Summary Card
 *
 * Pure presentational component displaying generation configuration summary.
 * Extracted from document-generator.tsx (lines 170-223)
 *
 * Following Clean Architecture:
 * - Presentation layer
 * - No business logic
 * - No state management
 * - Fully reusable
 */

'use client';

import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FileText, Table2, FileType, AlertTriangle } from 'lucide-react';
import type { ConverterInfo } from '@shared/types';

// ============================================================================
// Types
// ============================================================================

export interface GenerationSummaryCardProps {
  templateName: string;
  mappingName: string;
  excelRowCount: number;
  placeholders: string[];
  mapping: Record<string, string>;
  converterInfo?: ConverterInfo | null;
}

// ============================================================================
// Component
// ============================================================================

export function GenerationSummaryCard({
  templateName,
  mappingName,
  excelRowCount,
  placeholders,
  mapping,
  converterInfo,
}: GenerationSummaryCardProps) {
  const { t } = useTranslation();

  // Get converter display info
  const getConverterDisplay = () => {
    if (!converterInfo) {
      return { name: t('generation.detecting'), variant: 'secondary' as const, icon: FileType };
    }
    if (!converterInfo.available) {
      return { name: t('generation.noConverter'), variant: 'destructive' as const, icon: AlertTriangle };
    }
    return { name: converterInfo.name, variant: 'default' as const, icon: FileType };
  };

  const converterDisplay = getConverterDisplay();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('generation.summary')}</CardTitle>
        <CardDescription>{t('generation.reviewConfig')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* PDF Converter Info */}
        <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
          <div className="flex items-center space-x-2">
            <converterDisplay.icon className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">{t('generation.pdfConverter')}</span>
          </div>
          <Badge variant={converterDisplay.variant}>
            {converterDisplay.name}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {/* Template Info */}
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">{t('generation.template')}</span>
            </div>
            <p className="text-sm text-muted-foreground">{templateName}</p>
          </div>

          {/* Mapping Info */}
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <Table2 className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">{t('generation.mapping')}</span>
            </div>
            <p className="text-sm text-muted-foreground">{mappingName}</p>
          </div>

          {/* Total Rows */}
          <div className="space-y-2">
            <span className="text-sm font-medium">{t('generation.totalRows')}</span>
            <p className="text-2xl font-bold text-primary">{excelRowCount}</p>
          </div>

          {/* Documents to Generate */}
          <div className="space-y-2">
            <span className="text-sm font-medium">{t('generation.documentsToGenerate')}</span>
            <p className="text-2xl font-bold text-primary">{excelRowCount}</p>
          </div>
        </div>

        {/* Placeholder Mappings */}
        <div className="border-t pt-4">
          <p className="text-sm font-medium mb-2">{t('generation.placeholderMappings')}</p>
          <div className="grid grid-cols-2 gap-2">
            {placeholders.map((placeholder) => (
              <div
                key={placeholder}
                className="flex items-center space-x-2 text-xs p-2 bg-muted rounded"
              >
                <Badge variant="secondary" className="font-mono text-xs">
                  {placeholder}
                </Badge>
                <span className="text-muted-foreground/60">→</span>
                <span className="text-foreground/90">{mapping[placeholder]}</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
