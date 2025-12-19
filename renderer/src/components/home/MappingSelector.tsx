import { PlaceholderMapper } from "@/components/mapping/placeholder-mapper";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Database, Upload } from "lucide-react";
import type { TemplateData, MappingData } from "@shared/shared/types";
import type { ExcelDataState } from "@/hooks/use-home-page-state";

interface MappingSelectorProps {
  uploadedTemplate: TemplateData;
  excelData: ExcelDataState;
  mappingMode: "create" | "select";
  onModeChange: (mode: "create" | "select") => void;
  availableMappings: MappingData[];
  selectedMappingId: string;
  onMappingSelect: (id: string) => void;
  currentMapping: Record<string, string>;
  currentMappingId: string;
  onMappingComplete: (mapping: Record<string, string>, mappingId?: string) => void;
  onNavigateToGenerate: () => void;
}

export function MappingSelector({
  uploadedTemplate,
  excelData,
  mappingMode,
  onModeChange,
  availableMappings,
  selectedMappingId,
  onMappingSelect,
  currentMapping,
  currentMappingId,
  onMappingComplete,
  onNavigateToGenerate,
}: MappingSelectorProps) {
  const compatibleMappings = availableMappings.filter(
    (m) => m.template.id === uploadedTemplate.id
  );

  return (
    <>
      {/* Mapping Mode Selection */}
      <Card className="border-2 border-border">
        <CardHeader>
          <CardTitle className="text-xl">Mapping Configuration</CardTitle>
          <CardDescription>
            Create a new mapping or select from existing compatible mappings
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Mode Toggle */}
          <div className="flex gap-2 p-1 bg-muted rounded-lg">
            <Button
              type="button"
              variant={mappingMode === "create" ? "default" : "ghost"}
              size="sm"
              className="flex-1"
              onClick={() => {
                onModeChange("create");
              }}
            >
              <Upload className="h-4 w-4 mr-2" />
              Create New
            </Button>
            <Button
              type="button"
              variant={mappingMode === "select" ? "default" : "ghost"}
              size="sm"
              className="flex-1"
              onClick={() => onModeChange("select")}
              disabled={compatibleMappings.length === 0}
            >
              <Database className="h-4 w-4 mr-2" />
              Select Existing
            </Button>
          </div>

          {mappingMode === "select" && (
            <div>
              <Label className="font-semibold">Select Mapping *</Label>
              <Select value={selectedMappingId} onValueChange={onMappingSelect}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Choose a mapping..." />
                </SelectTrigger>
                <SelectContent>
                  {compatibleMappings.map((mapping) => (
                    <SelectItem key={mapping.id} value={mapping.id}>
                      {mapping.name} ({Object.keys(mapping.mappingConfig).length}{" "}
                      mappings)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {currentMappingId && (
                <div className="mt-4 p-4 bg-accent border border-accent rounded-lg">
                  <p className="text-sm font-semibold text-accent-foreground dark:text-foreground mb-2">
                    Mapping loaded successfully!
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {Object.keys(currentMapping).length} placeholders mapped
                  </p>
                  <Button
                    onClick={onNavigateToGenerate}
                    className="mt-3 w-full bg-gradient-to-r from-emerald-500 to-green-500"
                  >
                    Continue to Generate →
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {mappingMode === "create" && (
        <PlaceholderMapper
          placeholders={uploadedTemplate.placeholders}
          excelColumns={excelData.columns}
          templateId={uploadedTemplate.id}
          previewData={excelData.rows[0]}
          onMappingComplete={onMappingComplete}
        />
      )}
    </>
  );
}
