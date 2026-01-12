/**
 * Storage Settings Component
 *
 * Allows users to configure custom paths for templates, Excel files, and generated documents.
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  HardDrive,
  FolderOpen,
  FileText,
  FileSpreadsheet,
  FileOutput,
  RotateCcw,
  Save,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { useNotification } from '@/hooks/use-notification';
import { ipc } from '@/lib/ipc';

// ============================================================================
// Types
// ============================================================================

interface StorageSettingsData {
  settings: {
    id: string;
    templatesPath: string | null;
    excelPath: string | null;
    generatedPath: string | null;
  } | null;
  defaults: {
    templates: string;
    excel: string;
    generated: string;
  };
  currentPaths: {
    templates: string;
    excel: string;
    generated: string;
  };
}

interface StorageStats {
  stats: {
    templates: { count: number; size: number };
    excel: { count: number; size: number };
    generated: { count: number; size: number };
  };
}

interface PathFieldProps {
  icon: React.ElementType;
  label: string;
  description: string;
  value: string;
  defaultPath: string;
  stats: { count: number; size: number };
  onBrowse: () => void;
  onReset: () => void;
  isLoading: boolean;
  disabled?: boolean;
}

// ============================================================================
// Helper Functions
// ============================================================================

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

// ============================================================================
// PathField Component
// ============================================================================

function PathField({
  icon: Icon,
  label,
  description,
  value,
  defaultPath,
  stats,
  onBrowse,
  onReset,
  isLoading,
  disabled,
}: PathFieldProps) {
  const { t } = useTranslation();
  const isCustom = value !== defaultPath;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <Label className="font-medium">{label}</Label>
      </div>
      <p className="text-sm text-muted-foreground">{description}</p>
      <div className="flex gap-2">
        <Input
          value={value}
          readOnly
          className="flex-1 font-mono text-sm"
          disabled={disabled}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={onBrowse}
          disabled={isLoading || disabled}
        >
          <FolderOpen className="h-4 w-4 me-1" />
          {t('settings.browse')}
        </Button>
        {isCustom && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            disabled={isLoading || disabled}
          >
            <RotateCcw className="h-4 w-4 me-1" />
            {t('settings.useDefault')}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {stats.count > 0
          ? t('settings.storageStats', { count: stats.count, size: formatFileSize(stats.size) })
          : t('settings.noFiles')}
      </p>
    </div>
  );
}

// ============================================================================
// Component
// ============================================================================

export function StorageSettings() {
  const [settings, setSettings] = useState<StorageSettingsData | null>(null);
  const [stats, setStats] = useState<StorageStats['stats'] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // Local state for edited paths
  const [templatesPath, setTemplatesPath] = useState<string>('');
  const [excelPath, setExcelPath] = useState<string>('');
  const [generatedPath, setGeneratedPath] = useState<string>('');

  const { t } = useTranslation();
  const { success, error: showError } = useNotification();

  // Fetch settings and stats
  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [settingsData, statsData] = await Promise.all([
        ipc.storageSettings.get<StorageSettingsData>(),
        ipc.storageSettings.stats<StorageStats>(),
      ]);

      setSettings(settingsData);
      setStats(statsData.stats);

      // Initialize local state with current paths
      setTemplatesPath(settingsData.currentPaths.templates);
      setExcelPath(settingsData.currentPaths.excel);
      setGeneratedPath(settingsData.currentPaths.generated);
      setHasChanges(false);
    } catch (err) {
      showError(t('common.error'), String(err));
    } finally {
      setIsLoading(false);
    }
  }, [t, showError]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Check if there are unsaved changes
  useEffect(() => {
    if (!settings) return;
    const hasTemplateChange = templatesPath !== settings.currentPaths.templates;
    const hasExcelChange = excelPath !== settings.currentPaths.excel;
    const hasGeneratedChange = generatedPath !== settings.currentPaths.generated;
    setHasChanges(hasTemplateChange || hasExcelChange || hasGeneratedChange);
  }, [templatesPath, excelPath, generatedPath, settings]);

  // Browse for folder
  const handleBrowse = async (
    category: 'templates' | 'excel' | 'generated',
    currentPath: string
  ) => {
    try {
      const result = await ipc.storageSettings.browse<{
        canceled: boolean;
        path: string | null;
        valid: boolean;
        error?: string;
      }>({
        title: t(`settings.${category}Path`),
        defaultPath: currentPath,
        category,
      });

      if (result.canceled || !result.path) return;

      if (!result.valid) {
        showError(t('common.error'), result.error || t('settings.invalidPath'));
        return;
      }

      // Update local state
      switch (category) {
        case 'templates':
          setTemplatesPath(result.path);
          break;
        case 'excel':
          setExcelPath(result.path);
          break;
        case 'generated':
          setGeneratedPath(result.path);
          break;
      }
    } catch (err) {
      showError(t('common.error'), String(err));
    }
  };

  // Reset to default path
  const handleResetPath = (category: 'templates' | 'excel' | 'generated') => {
    if (!settings) return;
    switch (category) {
      case 'templates':
        setTemplatesPath(settings.defaults.templates);
        break;
      case 'excel':
        setExcelPath(settings.defaults.excel);
        break;
      case 'generated':
        setGeneratedPath(settings.defaults.generated);
        break;
    }
  };

  // Save settings
  const handleSave = async () => {
    if (!settings) return;

    try {
      setIsSaving(true);

      // Only send non-default paths
      const data = {
        templatesPath: templatesPath !== settings.defaults.templates ? templatesPath : null,
        excelPath: excelPath !== settings.defaults.excel ? excelPath : null,
        generatedPath: generatedPath !== settings.defaults.generated ? generatedPath : null,
      };

      await ipc.storageSettings.save(data);
      success(t('settings.storageSaveSuccess'));

      // Refresh data
      await fetchData();
    } catch (err) {
      showError(t('common.error'), String(err));
    } finally {
      setIsSaving(false);
    }
  };

  // Reset all to defaults
  const handleResetAll = async () => {
    try {
      setIsSaving(true);
      await ipc.storageSettings.reset();
      success(t('settings.storageResetSuccess'));
      await fetchData();
    } catch (err) {
      showError(t('common.error'), String(err));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading || !settings || !stats) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDrive className="h-5 w-5" />
            {t('settings.storageTitle')}
          </CardTitle>
          <CardDescription>{t('settings.storageDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Templates Path */}
          <PathField
            icon={FileText}
            label={t('settings.templatesPath')}
            description={t('settings.templatesPathDesc')}
            value={templatesPath}
            defaultPath={settings.defaults.templates}
            stats={stats.templates}
            onBrowse={() => handleBrowse('templates', templatesPath)}
            onReset={() => handleResetPath('templates')}
            isLoading={isSaving}
          />

          {/* Excel Path */}
          <PathField
            icon={FileSpreadsheet}
            label={t('settings.excelPath')}
            description={t('settings.excelPathDesc')}
            value={excelPath}
            defaultPath={settings.defaults.excel}
            stats={stats.excel}
            onBrowse={() => handleBrowse('excel', excelPath)}
            onReset={() => handleResetPath('excel')}
            isLoading={isSaving}
          />

          {/* Generated Path */}
          <PathField
            icon={FileOutput}
            label={t('settings.generatedPath')}
            description={t('settings.generatedPathDesc')}
            value={generatedPath}
            defaultPath={settings.defaults.generated}
            stats={stats.generated}
            onBrowse={() => handleBrowse('generated', generatedPath)}
            onReset={() => handleResetPath('generated')}
            isLoading={isSaving}
          />

          {/* Warning */}
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{t('settings.storageWarning')}</AlertDescription>
          </Alert>

          {/* Actions */}
          <div className="flex justify-between pt-4 border-t">
            <Button
              variant="outline"
              onClick={handleResetAll}
              disabled={isSaving}
            >
              <RotateCcw className="h-4 w-4 me-2" />
              {t('settings.resetAllDefaults')}
            </Button>
            <Button
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 me-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 me-2" />
              )}
              {t('settings.saveStorageSettings')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
