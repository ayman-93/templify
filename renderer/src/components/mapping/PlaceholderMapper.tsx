'use client';

import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ArrowRight, Save, AlertCircle, CheckCircle2, Sparkles, Mail, Phone } from 'lucide-react';
import type { ExcelRow } from '@shared/types';
import { ipc } from '@/lib/ipc';
import { loggers } from '@shared/utils/logger';

interface PlaceholderMapperProps {
  placeholders: string[];
  excelColumns: string[];
  templateId: string;
  initialMapping?: Record<string, string>;
  initialEmailColumn?: string;
  initialPhoneColumn?: string;
  onMappingComplete: (
    mapping: Record<string, string>,
    mappingId?: string,
    emailColumn?: string,
    phoneColumn?: string
  ) => void;
  previewData?: ExcelRow;
}

interface MappingCreateResponse {
  mapping: {
    id: string;
    emailColumn?: string;
    phoneColumn?: string;
  };
}

// Email column detection patterns
const EMAIL_PATTERNS = [
  /^e[-_]?mail$/i,
  /^email[-_]?address$/i,
  /^e[-_]?mail[-_]?addr(ess)?$/i,
  /^correo$/i,
  /^courriel$/i,
];

// Phone column detection patterns
const PHONE_PATTERNS = [
  /^phone$/i,
  /^phone[-_]?number$/i,
  /^tel(ephone)?$/i,
  /^mobile$/i,
  /^cell$/i,
  /^whatsapp$/i,
];

export function PlaceholderMapper({
  placeholders,
  excelColumns,
  templateId,
  initialMapping,
  initialEmailColumn,
  initialPhoneColumn,
  onMappingComplete,
  previewData,
}: PlaceholderMapperProps) {
  const [mapping, setMapping] = useState<Record<string, string>>(initialMapping || {});
  const [mappingName, setMappingName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [savedMappingId, setSavedMappingId] = useState<string>('');

  // Communication fields state
  const [emailColumn, setEmailColumn] = useState<string>(initialEmailColumn || '');
  const [phoneColumn, setPhoneColumn] = useState<string>(initialPhoneColumn || '');

  // Detect columns that might contain email/phone
  const detectedEmailColumns = useMemo(() => {
    return excelColumns.filter(col =>
      EMAIL_PATTERNS.some(pattern => pattern.test(col)) ||
      col.toLowerCase().includes('email')
    );
  }, [excelColumns]);

  const detectedPhoneColumns = useMemo(() => {
    return excelColumns.filter(col =>
      PHONE_PATTERNS.some(pattern => pattern.test(col)) ||
      col.toLowerCase().includes('phone') ||
      col.toLowerCase().includes('mobile') ||
      col.toLowerCase().includes('whatsapp')
    );
  }, [excelColumns]);

  // Auto-select detected email/phone columns on mount
  useEffect(() => {
    if (!initialEmailColumn && detectedEmailColumns.length > 0) {
      setEmailColumn(detectedEmailColumns[0]);
    }
    if (!initialPhoneColumn && detectedPhoneColumns.length > 0) {
      setPhoneColumn(detectedPhoneColumns[0]);
    }
  }, [detectedEmailColumns, detectedPhoneColumns, initialEmailColumn, initialPhoneColumn]);

  // Auto-suggest mappings based on name similarity
  useEffect(() => {
    if (initialMapping) return;

    const autoMapping: Record<string, string> = {};

    placeholders.forEach((placeholder) => {
      const lowerPlaceholder = placeholder.toLowerCase();

      // Try exact match first
      const exactMatch = excelColumns.find(
        (col) => col.toLowerCase() === lowerPlaceholder
      );

      if (exactMatch) {
        autoMapping[placeholder] = exactMatch;
        return;
      }

      // Try partial match
      const partialMatch = excelColumns.find((col) =>
        col.toLowerCase().includes(lowerPlaceholder) ||
        lowerPlaceholder.includes(col.toLowerCase())
      );

      if (partialMatch) {
        autoMapping[placeholder] = partialMatch;
      }
    });

    setMapping(autoMapping);
  }, [placeholders, excelColumns, initialMapping]);

  const handleMappingChange = (placeholder: string, column: string) => {
    setMapping((prev) => ({
      ...prev,
      [placeholder]: column,
    }));
    setSaveSuccess(false);
    setSavedMappingId(''); // Reset saved ID when mapping changes
  };

  const handleEmailColumnChange = (value: string) => {
    setEmailColumn(value === '__none__' ? '' : value);
    setSaveSuccess(false);
    setSavedMappingId('');
  };

  const handlePhoneColumnChange = (value: string) => {
    setPhoneColumn(value === '__none__' ? '' : value);
    setSaveSuccess(false);
    setSavedMappingId('');
  };

  const handleSaveMapping = async () => {
    if (!mappingName.trim()) {
      setSaveError('Please enter a mapping name');
      return;
    }

    setIsSaving(true);
    setSaveError('');

    try {
      const data = await ipc.mappings.create<MappingCreateResponse>({
        name: mappingName,
        templateId,
        mappingConfig: mapping,
        emailColumn: emailColumn || undefined,
        phoneColumn: phoneColumn || undefined,
      });

      setSaveSuccess(true);
      setSavedMappingId(data.mapping.id);
      onMappingComplete(mapping, data.mapping.id, emailColumn || undefined, phoneColumn || undefined);
    } catch (err) {
      loggers.ui.error('Save error:', { error: err instanceof Error ? err.message : err });
      setSaveError(err instanceof Error ? err.message : 'Failed to save mapping');
    } finally {
      setIsSaving(false);
    }
  };

  const handleContinue = () => {
    // Only proceed if mapping is saved and we have an ID
    if (savedMappingId) {
      onMappingComplete(mapping, savedMappingId, emailColumn || undefined, phoneColumn || undefined);
    }
  };

  const { t } = useTranslation();
  const isMappingComplete = placeholders.every((p) => mapping[p]);
  const mappedCount = Object.keys(mapping).filter((k) => mapping[k]).length;

  return (
    <div className="space-y-6">
      {/* Progress Indicator */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <span className="font-medium">
                {t('mapping.progress', { current: mappedCount, total: placeholders.length })}
              </span>
            </div>
            {isMappingComplete && (
              <Badge variant="default" className="bg-accent0">
                <CheckCircle2 className="h-3 w-3 me-1" />
                {t('common.completed')}
              </Badge>
            )}
          </div>
          <div className="w-full bg-secondary rounded-full h-2">
            <div
              className="bg-accent0 h-2 rounded-full transition-all duration-300"
              style={{ width: `${(mappedCount / placeholders.length) * 100}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Mapping Interface */}
      <Card>
        <CardHeader>
          <CardTitle>{t('mapping.mapPlaceholders')}</CardTitle>
          <CardDescription>
            {t('mapping.connectPlaceholders')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {placeholders.map((placeholder) => (
            <div key={placeholder} className="flex items-center space-x-4 p-4 border rounded-lg bg-card">
              <div className="flex-1">
                <Label className="text-sm font-medium text-foreground/90 mb-1">
                  {t('mapping.templatePlaceholder')}
                </Label>
                <div className="flex items-center space-x-2">
                  <Badge variant="secondary" className="font-mono">
                    {'{' + placeholder + '}'}
                  </Badge>
                </div>
              </div>

              <ArrowRight className="h-5 w-5 text-muted-foreground/60 flex-shrink-0" />

              <div className="flex-1">
                <Label className="text-sm font-medium text-foreground/90 mb-1">
                  {t('mapping.excelColumn')}
                </Label>
                <Select
                  value={mapping[placeholder] || ''}
                  onValueChange={(value) => handleMappingChange(placeholder, value)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t('mapping.selectColumn')} />
                  </SelectTrigger>
                  <SelectContent>
                    {excelColumns.map((column) => (
                      <SelectItem key={column} value={column}>
                        {column}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {previewData && mapping[placeholder] && (
                <div className="flex-1">
                  <Label className="text-sm font-medium text-foreground/90 mb-1">
                    {t('common.preview')}
                  </Label>
                  <div className="text-sm text-muted-foreground p-2 bg-muted rounded border truncate">
                    {previewData[mapping[placeholder]] || '(empty)'}
                  </div>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Preview Card */}
      {previewData && isMappingComplete && (
        <Card className="border-accent bg-accent">
          <CardHeader>
            <CardTitle className="text-accent-foreground dark:text-foreground">{t('common.preview')}</CardTitle>
            <CardDescription className="text-muted-foreground">
              {t('email.usingSampleData')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-card rounded border">
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {placeholders.map((placeholder) => {
                  const column = mapping[placeholder];
                  const value = column ? previewData[column] : `{{${placeholder}}}`;
                  return (
                    <span key={placeholder}>
                      <span className="font-medium text-primary">{value}</span>{' '}
                    </span>
                  );
                })}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Communication Fields (Optional) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            {t('mapping.communicationFields')}
            <Badge variant="secondary" className="text-xs">{t('common.optional')}</Badge>
          </CardTitle>
          <CardDescription>
            {t('mapping.communicationDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Email Column */}
          <div className="flex items-center space-x-4 p-4 border rounded-lg bg-muted/30">
            <div className="flex-1">
              <Label className="text-sm font-medium flex items-center gap-2 mb-2">
                <Mail className="h-4 w-4" />
                {t('mapping.emailColumn')}
              </Label>
              <Select
                value={emailColumn || '__none__'}
                onValueChange={handleEmailColumnChange}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t('mapping.selectColumnOptional')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">
                    <span className="text-muted-foreground">{t('mapping.noneOptional')}</span>
                  </SelectItem>
                  {excelColumns.map((column) => (
                    <SelectItem key={column} value={column}>
                      {column}
                      {detectedEmailColumns.includes(column) && (
                        <Badge variant="secondary" className="ms-2 text-xs">
                          {t('common.detected')}
                        </Badge>
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                {t('mapping.emailColumnHelp')}
              </p>
            </div>

            {previewData && emailColumn && (
              <div className="flex-1">
                <Label className="text-sm font-medium text-foreground/90 mb-2 block">
                  {t('common.preview')}
                </Label>
                <div className="text-sm text-muted-foreground p-2 bg-muted rounded border truncate">
                  {previewData[emailColumn] || '(empty)'}
                </div>
              </div>
            )}
          </div>

          {/* Phone Column */}
          <div className="flex items-center space-x-4 p-4 border rounded-lg bg-muted/30">
            <div className="flex-1">
              <Label className="text-sm font-medium flex items-center gap-2 mb-2">
                <Phone className="h-4 w-4" />
                {t('mapping.phoneColumn')}
              </Label>
              <Select
                value={phoneColumn || '__none__'}
                onValueChange={handlePhoneColumnChange}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t('mapping.selectColumnOptional')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">
                    <span className="text-muted-foreground">{t('mapping.noneOptional')}</span>
                  </SelectItem>
                  {excelColumns.map((column) => (
                    <SelectItem key={column} value={column}>
                      {column}
                      {detectedPhoneColumns.includes(column) && (
                        <Badge variant="secondary" className="ms-2 text-xs">
                          {t('common.detected')}
                        </Badge>
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                {t('mapping.phoneColumnHelp')}
              </p>
            </div>

            {previewData && phoneColumn && (
              <div className="flex-1">
                <Label className="text-sm font-medium text-foreground/90 mb-2 block">
                  {t('common.preview')}
                </Label>
                <div className="text-sm text-muted-foreground p-2 bg-muted rounded border truncate">
                  {previewData[phoneColumn] || '(empty)'}
                </div>
              </div>
            )}
          </div>

          {/* Info Alert - keeping this simple as dynamic messages */}
          {(emailColumn || phoneColumn) && (
            <Alert className="border-primary/50 bg-primary/5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              <AlertDescription className="text-sm">
                {emailColumn && phoneColumn ? (
                  <>{t('common.configured')}: {t('mapping.emailColumn')}, {t('mapping.phoneColumn')}</>
                ) : emailColumn ? (
                  <>{t('common.configured')}: {t('mapping.emailColumn')}</>
                ) : (
                  <>{t('common.configured')}: {t('mapping.phoneColumn')}</>
                )}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Save Mapping */}
      <Card>
        <CardHeader>
          <CardTitle>{t('mapping.saveMappingConfig')}</CardTitle>
          <CardDescription>
            {t('mapping.saveMappingDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="mapping-name">{t('mapping.mappingName')}</Label>
            <Input
              id="mapping-name"
              placeholder={t('mapping.mappingNamePlaceholder')}
              value={mappingName}
              onChange={(e) => setMappingName(e.target.value)}
              className="mt-1"
            />
          </div>

          {saveError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          )}

          {saveSuccess && (
            <Alert className="border-primary bg-accent">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              <AlertDescription className="text-muted-foreground">
                {t('common.success')}!
              </AlertDescription>
            </Alert>
          )}

          {isMappingComplete && !savedMappingId && (
            <Alert className="border-yellow-500 dark:border-yellow-600 bg-yellow-50 dark:bg-yellow-950/20">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-700">
                {t('mapping.saveForFuture')}
              </AlertDescription>
            </Alert>
          )}

          <div className="flex space-x-3">
            <Button
              onClick={handleSaveMapping}
              disabled={!isMappingComplete || isSaving || !mappingName.trim()}
              variant="outline"
              className="flex-1"
            >
              <Save className="h-4 w-4 me-2" />
              {isSaving ? t('common.loading') : t('mapping.saveMapping')}
            </Button>

            <Button
              onClick={handleContinue}
              disabled={!isMappingComplete || !savedMappingId}
              className="flex-1"
            >
              {t('mapping.continueToGenerate')}
              <ArrowRight className="h-4 w-4 ms-2" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Warning if mapping incomplete */}
      {!isMappingComplete && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {t('common.required')}: {placeholders.filter((p) => !mapping[p]).join(', ')}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
