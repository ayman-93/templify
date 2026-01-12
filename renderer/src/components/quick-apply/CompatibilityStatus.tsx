'use client';

import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CompatibilityIssue } from '@/store/quick-apply.store';

// ============================================================================
// Types
// ============================================================================

interface CompatibilityStatusProps {
  issues: CompatibilityIssue[];
  missingColumns: string[];
  isReady: boolean;
  hasSelections: boolean;
}

// ============================================================================
// Component
// ============================================================================

export function CompatibilityStatus({
  issues,
  missingColumns,
  isReady,
  hasSelections,
}: CompatibilityStatusProps) {
  const { t } = useTranslation();

  if (isReady) {
    return (
      <div className="flex items-center gap-2 p-2 rounded-lg bg-green-500/10 border border-green-500/20">
        <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
        <span className="text-sm text-green-700 dark:text-green-400">
          {t('quickApply.readyToGenerate')}
        </span>
      </div>
    );
  }

  if (!hasSelections) {
    return null;
  }

  if (issues.length === 0) {
    return (
      <div className="flex items-center gap-2 p-2 rounded-lg bg-muted/50">
        <Info className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">{t('quickApply.selectAllThree')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {issues.map((issue, idx) => (
        <div
          key={idx}
          className={cn(
            'flex items-start gap-2 p-2 rounded-lg text-sm',
            issue.severity === 'error'
              ? 'bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400'
              : 'bg-yellow-500/10 border border-yellow-500/20 text-yellow-700 dark:text-yellow-400'
          )}
        >
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>
            {issue.type === 'missing_columns'
              ? t(issue.message, { columns: missingColumns.join(', ') })
              : t(issue.message)}
          </span>
        </div>
      ))}
    </div>
  );
}
