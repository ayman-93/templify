'use client';

import { useState, useEffect } from 'react';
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
import { ArrowRight, Save, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import type { ExcelRow } from '@/shared/types';

interface PlaceholderMapperProps {
  placeholders: string[];
  excelColumns: string[];
  templateId: string;
  initialMapping?: Record<string, string>;
  onMappingComplete: (mapping: Record<string, string>, mappingId?: string) => void;
  previewData?: ExcelRow;
}

export function PlaceholderMapper({
  placeholders,
  excelColumns,
  templateId,
  initialMapping,
  onMappingComplete,
  previewData,
}: PlaceholderMapperProps) {
  const [mapping, setMapping] = useState<Record<string, string>>(initialMapping || {});
  const [mappingName, setMappingName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [savedMappingId, setSavedMappingId] = useState<string>('');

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

  const handleSaveMapping = async () => {
    if (!mappingName.trim()) {
      setSaveError('Please enter a mapping name');
      return;
    }

    setIsSaving(true);
    setSaveError('');

    try {
      const response = await fetch('/api/mappings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: mappingName,
          templateId,
          mappingConfig: mapping,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSaveSuccess(true);
        setSavedMappingId(data.mapping.id);
        onMappingComplete(mapping, data.mapping.id);
      } else {
        setSaveError(data.error || 'Failed to save mapping');
      }
    } catch (error) {
      console.error('Save error:', error);
      setSaveError('Failed to save mapping');
    } finally {
      setIsSaving(false);
    }
  };

  const handleContinue = () => {
    // Only proceed if mapping is saved and we have an ID
    if (savedMappingId) {
      onMappingComplete(mapping, savedMappingId);
    }
  };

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
                Mapping Progress: {mappedCount} / {placeholders.length}
              </span>
            </div>
            {isMappingComplete && (
              <Badge variant="default" className="bg-accent0">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Complete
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
          <CardTitle>Map Placeholders to Excel Columns</CardTitle>
          <CardDescription>
            Connect each placeholder in your template to the corresponding column in your Excel file
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {placeholders.map((placeholder) => (
            <div key={placeholder} className="flex items-center space-x-4 p-4 border rounded-lg bg-card">
              <div className="flex-1">
                <Label className="text-sm font-medium text-foreground/90 mb-1">
                  Template Placeholder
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
                  Excel Column
                </Label>
                <Select
                  value={mapping[placeholder] || ''}
                  onValueChange={(value) => handleMappingChange(placeholder, value)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select column..." />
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
                    Sample Value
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
            <CardTitle className="text-accent-foreground dark:text-foreground">Preview Generated Text</CardTitle>
            <CardDescription className="text-muted-foreground">
              Sample output using the first row of your Excel data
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

      {/* Save Mapping */}
      <Card>
        <CardHeader>
          <CardTitle>Save Mapping Configuration</CardTitle>
          <CardDescription>
            Save this mapping to reuse it later with the same template
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="mapping-name">Mapping Name</Label>
            <Input
              id="mapping-name"
              placeholder="e.g., Customer Invoice Mapping"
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
                Mapping saved successfully!
              </AlertDescription>
            </Alert>
          )}

          {isMappingComplete && !savedMappingId && (
            <Alert className="border-yellow-500 dark:border-yellow-600 bg-yellow-50 dark:bg-yellow-950/20">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-700">
                Please save your mapping configuration before continuing to generate documents.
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
              <Save className="h-4 w-4 mr-2" />
              {isSaving ? 'Saving...' : 'Save Mapping'}
            </Button>

            <Button
              onClick={handleContinue}
              disabled={!isMappingComplete || !savedMappingId}
              className="flex-1"
            >
              Continue to Generate
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Warning if mapping incomplete */}
      {!isMappingComplete && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Please map all placeholders to Excel columns before continuing.
            Missing: {placeholders.filter((p) => !mapping[p]).join(', ')}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
