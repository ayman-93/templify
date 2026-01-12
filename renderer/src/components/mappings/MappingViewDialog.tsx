"use client";

import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FileText, ArrowRight } from "lucide-react";

interface Mapping {
  id: string;
  name: string;
  mappingConfig: Record<string, string>;
  emailColumn?: string | null;
  phoneColumn?: string | null;
  createdAt: string;
  template: {
    id: string;
    name: string;
    placeholders: string[];
  };
}

interface MappingViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mapping: Mapping | null;
}

export function MappingViewDialog({
  open,
  onOpenChange,
  mapping,
}: MappingViewDialogProps) {
  const { t } = useTranslation();

  if (!mapping) return null;

  const mappingEntries = Object.entries(mapping.mappingConfig);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        {/* Header */}
        <DialogHeader className="shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <FileText className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold">
                {mapping.name}
              </DialogTitle>
              <p className="text-sm text-muted-foreground mt-0.5">
                {t('mapping.forTemplate', { template: mapping.template.name })}
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* Content */}
        <div className="flex-1 overflow-auto mt-4">
          {/* Mapping Table */}
          <div className="border rounded-lg">
            <Table>
              <TableHeader sticky>
                <TableRow>
                  <TableHead className="w-1/2">{t('mapping.templatePlaceholder')}</TableHead>
                  <TableHead className="w-12"></TableHead>
                  <TableHead className="w-1/2">{t('mapping.excelColumn')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mappingEntries.map(([placeholder, column]) => (
                  <TableRow key={placeholder}>
                    <TableCell>
                      <Badge variant="secondary">{placeholder}</Badge>
                    </TableCell>
                    <TableCell>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{column}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Communication Fields */}
          {(mapping.emailColumn || mapping.phoneColumn) && (
            <div className="mt-4 p-4 bg-muted/30 rounded-lg">
              <h4 className="text-sm font-medium mb-2">{t('mapping.communicationFields')}</h4>
              <div className="space-y-2">
                {mapping.emailColumn && (
                  <div className="flex items-center gap-2 text-sm">
                    <Badge variant="outline">{t('mapping.emailColumn')}</Badge>
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <span>{mapping.emailColumn}</span>
                  </div>
                )}
                {mapping.phoneColumn && (
                  <div className="flex items-center gap-2 text-sm">
                    <Badge variant="outline">{t('mapping.phoneColumn')}</Badge>
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <span>{mapping.phoneColumn}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
