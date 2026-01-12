import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/search-input';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  FileText,
  MoreVertical,
  Edit,
  Trash2,
  Download,
  Calendar,
  Hash,
  Eye,
} from 'lucide-react';
import { useNotification } from '@/hooks/use-notification';
import { ipc } from '@/lib/ipc';
import { TemplatePreviewDialog } from '@/components/templates/TemplatePreviewDialog';
import { useQuickApplyStore } from '@/store/quick-apply.store';

interface Template {
  id: string;
  name: string;
  description: string | null;
  placeholders: string[];
  createdAt: string;
  updatedAt: string;
  _count: {
    mappings: number;
    jobs: number;
  };
}

interface TemplatesListResponse {
  templates: Template[];
}

export default function TemplatesPage() {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [filteredTemplates, setFilteredTemplates] = useState<Template[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewTemplate, setPreviewTemplate] = useState<{ id: string; name: string } | null>(null);

  const { error: showError } = useNotification();
  const { setTemplate } = useQuickApplyStore();

  const fetchTemplates = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await ipc.templates.list<TemplatesListResponse>();
      setTemplates(data.templates);
      setFilteredTemplates(data.templates);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.fetchFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  useEffect(() => {
    if (searchQuery) {
      const filtered = templates.filter(
        (template) =>
          template.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          template.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          template.placeholders.some((p) =>
            p.toLowerCase().includes(searchQuery.toLowerCase())
          )
      );
      setFilteredTemplates(filtered);
    } else {
      setFilteredTemplates(templates);
    }
  }, [searchQuery, templates]);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(t('template.confirmDelete', { name }))) {
      return;
    }

    try {
      await ipc.templates.delete(id);
      await fetchTemplates();
    } catch (err) {
      showError(err instanceof Error ? err.message : t('errors.deleteFailed'));
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div>
      <div className="container mx-auto py-12 px-4">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-foreground mb-2">{t('template.library')}</h1>
          <p className="text-muted-foreground">{t('template.manageTemplates')}</p>
        </div>

        {/* Search Bar */}
        <div className="mb-6">
          <SearchInput
            placeholder={t('template.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Templates Grid */}
        {isLoading ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">{t('template.loading')}</p>
          </div>
        ) : error ? (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="pt-6">
              <p className="text-red-600">{error}</p>
            </CardContent>
          </Card>
        ) : filteredTemplates.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {searchQuery ? t('template.noTemplatesFound') : t('template.noTemplatesYet')}
              </h3>
              <p className="text-muted-foreground">
                {searchQuery
                  ? t('common.adjustSearch')
                  : t('template.uploadFirst')}
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="mb-4 text-sm text-muted-foreground">
              {t('template.showingCount', { filtered: filteredTemplates.length, total: templates.length })}
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredTemplates.map((template) => (
                <Card key={template.id} variant="enhanced" hoverColor="indigo">
                  <CardHeader>
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <CardTitle className="flex items-center space-x-2 mb-2">
                          <FileText className="h-5 w-5 text-primary" />
                          <span className="truncate">{template.name}</span>
                        </CardTitle>
                        {template.description && (
                          <CardDescription className="line-clamp-2">
                            {template.description}
                          </CardDescription>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        onClick={() => setPreviewTemplate({ id: template.id, name: template.name })}
                        title={t('template.preview')}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem>
                            <Edit className="h-4 w-4 me-2" />
                            {t('common.edit')}
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Download className="h-4 w-4 me-2" />
                            {t('common.download')}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-red-600"
                            onClick={() => handleDelete(template.id, template.name)}
                          >
                            <Trash2 className="h-4 w-4 me-2" />
                            {t('common.delete')}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Placeholders */}
                    <div>
                      <p className="text-xs font-medium text-foreground/90 mb-2">
                        {t('template.placeholders')} ({template.placeholders.length})
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {template.placeholders.slice(0, 6).map((placeholder) => (
                          <Badge key={placeholder} variant="secondary" className="text-xs">
                            {placeholder}
                          </Badge>
                        ))}
                        {template.placeholders.length > 6 && (
                          <Badge variant="outline" className="text-xs">
                            {t('common.plusMore', { count: template.placeholders.length - 6 })}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">{t('nav.mappings')}</p>
                        <div className="flex items-center gap-1">
                          <Hash className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm font-semibold">
                            {template._count.mappings}
                          </span>
                        </div>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">{t('template.generated')}</p>
                        <div className="flex items-center gap-1">
                          <Hash className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm font-semibold">
                            {template._count.jobs}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Date */}
                    <div className="flex items-center gap-1 text-xs text-muted-foreground pt-2 border-t">
                      <Calendar className="h-3 w-3" />
                      <span>{t('common.created')} {formatDate(template.createdAt)}</span>
                    </div>

                    {/* Action Button */}
                    <Button
                      className="w-full"
                      variant="outline"
                      onClick={() =>
                        setTemplate({
                          id: template.id,
                          name: template.name,
                          placeholders: template.placeholders,
                          description: template.description || undefined,
                        })
                      }
                    >
                      {t('template.useTemplate')}
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Template Preview Dialog */}
      <TemplatePreviewDialog
        open={!!previewTemplate}
        onOpenChange={(open) => !open && setPreviewTemplate(null)}
        templateId={previewTemplate?.id ?? ''}
        templateName={previewTemplate?.name ?? ''}
      />
    </div>
  );
}
