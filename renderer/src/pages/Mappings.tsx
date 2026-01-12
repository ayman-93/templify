import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/search-input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Trash2,
  Calendar,
  FileText,
  Eye,
} from 'lucide-react';
import { useNotification } from '@/hooks/use-notification';
import { ipc } from '@/lib/ipc';
import { MappingViewDialog } from '@/components/mappings/MappingViewDialog';
import { useQuickApplyStore } from '@/store/quick-apply.store';

interface Mapping {
  id: string;
  name: string;
  mappingConfig: Record<string, string>;
  excelFilePath: string | null;
  createdAt: string;
  updatedAt: string;
  template: {
    id: string;
    name: string;
    placeholders: string[];
  };
}

interface MappingsListResponse {
  mappings: Mapping[];
}

export default function MappingsPage() {
  const { t } = useTranslation();
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [filteredMappings, setFilteredMappings] = useState<Mapping[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMapping, setViewMapping] = useState<Mapping | null>(null);

  const { error: showError } = useNotification();
  const { setMappingWithTemplate } = useQuickApplyStore();

  const fetchMappings = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await ipc.mappings.list<MappingsListResponse>();
      setMappings(data.mappings);
      setFilteredMappings(data.mappings);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.fetchFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchMappings();
  }, [fetchMappings]);

  useEffect(() => {
    if (searchQuery) {
      const filtered = mappings.filter(
        (mapping) =>
          mapping.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          mapping.template.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredMappings(filtered);
    } else {
      setFilteredMappings(mappings);
    }
  }, [searchQuery, mappings]);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(t('mapping.confirmDelete', { name }))) {
      return;
    }

    try {
      await ipc.mappings.delete(id);
      await fetchMappings();
    } catch (err) {
      showError(err instanceof Error ? err.message : t('errors.deleteFailed'));
    }
  };

  const handleQuickApply = (mapping: Mapping) => {
    setMappingWithTemplate(
      {
        id: mapping.id,
        name: mapping.name,
        mappingConfig: mapping.mappingConfig,
        templateId: mapping.template.id,
        templateName: mapping.template.name,
      },
      {
        id: mapping.template.id,
        name: mapping.template.name,
        placeholders: mapping.template.placeholders,
      }
    );
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getMappingCount = (config: Record<string, string>) => {
    return Object.keys(config).length;
  };

  return (
    <div>
      <div className="container mx-auto py-12 px-4">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-foreground mb-2">{t('mapping.library')}</h1>
          <p className="text-muted-foreground">{t('mapping.reuseSaved')}</p>
        </div>

        {/* Search Bar */}
        <div className="mb-6">
          <SearchInput
            placeholder={t('mapping.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Mappings List */}
        <Card>
          {isLoading ? (
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">{t('mapping.loading')}</p>
            </CardContent>
          ) : error ? (
            <CardContent className="py-6">
              <p className="text-red-600">{error}</p>
            </CardContent>
          ) : filteredMappings.length === 0 ? (
            <CardContent className="py-12 text-center">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {searchQuery ? t('mapping.noMappingsFound') : t('mapping.noMappingsYet')}
              </h3>
              <p className="text-muted-foreground">
                {searchQuery
                  ? t('common.adjustSearch')
                  : t('mapping.createFirst')}
              </p>
            </CardContent>
          ) : (
            <>
              <CardHeader>
                <CardDescription>
                  {t('mapping.showingCount', { filtered: filteredMappings.length, total: mappings.length })}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader sticky>
                    <TableRow>
                      <TableHead>{t('mapping.mappingName')}</TableHead>
                      <TableHead>{t('nav.templates')}</TableHead>
                      <TableHead>{t('template.placeholders')}</TableHead>
                      <TableHead>{t('common.created')}</TableHead>
                      <TableHead className="text-end">{t('common.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMappings.map((mapping) => (
                      <TableRow key={mapping.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{mapping.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {t('mapping.mappedFields', { count: getMappingCount(mapping.mappingConfig) })}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-primary" />
                            <span className="text-sm">{mapping.template.name}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {Object.keys(mapping.mappingConfig)
                              .slice(0, 3)
                              .map((key) => (
                                <Badge key={key} variant="secondary" className="text-xs">
                                  {key}
                                </Badge>
                              ))}
                            {Object.keys(mapping.mappingConfig).length > 3 && (
                              <Badge variant="outline" className="text-xs">
                                +{Object.keys(mapping.mappingConfig).length - 3}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            <span>{formatDate(mapping.createdAt)}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-end">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleQuickApply(mapping)}
                            >
                              {t('mapping.quickApply')}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setViewMapping(mapping)}
                              title={t('common.view')}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDelete(mapping.id, mapping.name)}
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  </Table>
                </div>
              </CardContent>
            </>
          )}
        </Card>
      </div>

      {/* View Mapping Dialog */}
      <MappingViewDialog
        open={!!viewMapping}
        onOpenChange={(open) => !open && setViewMapping(null)}
        mapping={viewMapping}
      />
    </div>
  );
}
