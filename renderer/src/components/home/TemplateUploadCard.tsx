import { FileUpload } from "@/components/upload/file-upload";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileText, Database, Upload, Loader2 } from "lucide-react";
import type { TemplateData } from "@shared/shared/types";

interface TemplateUploadCardProps {
  // Mode
  templateMode: "upload" | "select";
  onModeChange: (mode: "upload" | "select") => void;
  onClearTemplate: () => void;

  // Upload mode
  templateName: string;
  onTemplateNameChange: (name: string) => void;
  templateDescription: string;
  onTemplateDescriptionChange: (desc: string) => void;
  templateFile: File | null;
  onFileSelect: (file: File | null) => void;
  onUpload: () => void;

  // Select mode
  availableTemplates: TemplateData[];
  selectedTemplateId: string;
  onTemplateSelect: (id: string) => void;

  // Shared
  uploadedTemplate: TemplateData | null;
  isUploading: boolean;
  isLoadingData: boolean;
}

export function TemplateUploadCard({
  templateMode,
  onModeChange,
  onClearTemplate,
  templateName,
  onTemplateNameChange,
  templateDescription,
  onTemplateDescriptionChange,
  templateFile,
  onFileSelect,
  onUpload,
  availableTemplates,
  selectedTemplateId,
  onTemplateSelect,
  uploadedTemplate,
  isUploading,
  isLoadingData,
}: TemplateUploadCardProps) {
  return (
    <Card className="border-2 border-border shadow-xl transition-all duration-300 hover:shadow-2xl hover:shadow-purple-500/20 hover:-translate-y-0.5">
      <CardHeader>
        <CardTitle className="text-2xl flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-sm font-bold">
            1
          </span>
          Template
        </CardTitle>
        <CardDescription className="text-base">
          Upload new template or select from existing
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Mode Toggle */}
        <div className="flex gap-2 p-1 bg-muted rounded-lg">
          <Button
            type="button"
            variant={templateMode === "upload" ? "default" : "ghost"}
            size="sm"
            className="flex-1"
            onClick={() => {
              onModeChange("upload");
              onClearTemplate();
            }}
          >
            <Upload className="h-4 w-4 mr-2" />
            Upload New
          </Button>
          <Button
            type="button"
            variant={templateMode === "select" ? "default" : "ghost"}
            size="sm"
            className="flex-1"
            onClick={() => onModeChange("select")}
            disabled={availableTemplates.length === 0}
          >
            <Database className="h-4 w-4 mr-2" />
            Select Existing
          </Button>
        </div>

        {templateMode === "upload" ? (
          <>
            <div>
              <Label htmlFor="template-name" className="font-semibold">
                Template Name *
              </Label>
              <Input
                id="template-name"
                placeholder="e.g., Invoice Template"
                value={templateName}
                onChange={(e) => onTemplateNameChange(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="template-description" className="font-semibold">
                Description
              </Label>
              <Input
                id="template-description"
                placeholder="Optional description"
                value={templateDescription}
                onChange={(e) => onTemplateDescriptionChange(e.target.value)}
                className="mt-1"
              />
            </div>

            <FileUpload
              accept={{
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
                  [".docx"],
              }}
              label="Document Template"
              description="Upload .docx file with {placeholder} syntax"
              onFileSelect={onFileSelect}
              onFileRemove={() => onFileSelect(null)}
              uploadedFile={templateFile}
              isUploading={isUploading}
            />

            <Button
              onClick={onUpload}
              disabled={!templateFile || !templateName || isUploading}
              className="w-full bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-semibold shadow-lg"
            >
              {isUploading ? "Uploading..." : "Upload Template"}
            </Button>
          </>
        ) : (
          <>
            <div>
              <Label className="font-semibold">Select Template *</Label>
              <Select value={selectedTemplateId} onValueChange={onTemplateSelect}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Choose a template..." />
                </SelectTrigger>
                <SelectContent>
                  {isLoadingData ? (
                    <div className="flex items-center justify-center p-4">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                  ) : availableTemplates.length === 0 ? (
                    <div className="p-4 text-sm text-muted-foreground text-center">
                      No templates available
                    </div>
                  ) : (
                    availableTemplates.map((template) => (
                      <SelectItem key={template.id} value={template.id}>
                        {template.name} ({template.placeholders.length} placeholders)
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {uploadedTemplate && (
              <div className="p-4 bg-accent border border-accent rounded-lg space-y-2">
                <div className="flex items-center gap-2 text-accent-foreground dark:text-foreground font-semibold">
                  <FileText className="h-4 w-4" />
                  {uploadedTemplate.name}
                </div>
                <p className="text-sm text-muted-foreground">
                  {uploadedTemplate.placeholders.length} placeholders detected
                </p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {uploadedTemplate.placeholders.slice(0, 5).map((p: string) => (
                    <Badge key={p} variant="secondary" className="text-xs">
                      {"{" + p + "}"}
                    </Badge>
                  ))}
                  {uploadedTemplate.placeholders.length > 5 && (
                    <Badge variant="secondary" className="text-xs">
                      +{uploadedTemplate.placeholders.length - 5} more
                    </Badge>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
