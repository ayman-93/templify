import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  Search,
  Trash2,
  ArrowRight,
  Calendar,
  FileText,
} from 'lucide-react';
import { useNotification } from '@/hooks/use-notification';
import { ipc } from '@/lib/ipc';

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
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [filteredMappings, setFilteredMappings] = useState<Mapping[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const { error: showError } = useNotification();

  useEffect(() => {
    fetchMappings();
  }, []);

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

  const fetchMappings = async () => {
    setIsLoading(true);
    try {
      const data = await ipc.mappings.list<MappingsListResponse>();
      setMappings(data.mappings);
      setFilteredMappings(data.mappings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch mappings');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete mapping "${name}"?`)) {
      return;
    }

    try {
      await ipc.mappings.delete(id);
      await fetchMappings();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Failed to delete mapping");
    }
  };

  const handleQuickApply = (mapping: Mapping) => {
    // Store mapping in localStorage for quick access
    localStorage.setItem('quickApplyMapping', JSON.stringify(mapping));
    window.location.href = `/#/?templateId=${mapping.template.id}&mappingId=${mapping.id}`;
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
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-bold text-foreground mb-2">Mapping Library</h1>
            <p className="text-muted-foreground">Reuse saved placeholder mappings</p>
          </div>
          <Link to="/">
            <Button size="lg">
              <ArrowRight className="h-4 w-4 mr-2" />
              Create New Mapping
            </Button>
          </Link>
        </div>

        {/* Search Bar */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search mappings by name or template..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* Mappings List */}
        <Card>
          {isLoading ? (
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">Loading mappings...</p>
            </CardContent>
          ) : error ? (
            <CardContent className="py-6">
              <p className="text-red-600">{error}</p>
            </CardContent>
          ) : filteredMappings.length === 0 ? (
            <CardContent className="py-12 text-center">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {searchQuery ? 'No mappings found' : 'No saved mappings yet'}
              </h3>
              <p className="text-muted-foreground mb-4">
                {searchQuery
                  ? 'Try adjusting your search query'
                  : 'Create your first mapping to get started'}
              </p>
              {!searchQuery && (
                <Link to="/">
                  <Button>
                    <ArrowRight className="h-4 w-4 mr-2" />
                    Create Mapping
                  </Button>
                </Link>
              )}
            </CardContent>
          ) : (
            <>
              <CardHeader>
                <CardDescription>
                  Showing {filteredMappings.length} of {mappings.length} mappings
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mapping Name</TableHead>
                      <TableHead>Template</TableHead>
                      <TableHead>Placeholders</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMappings.map((mapping) => (
                      <TableRow key={mapping.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{mapping.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {getMappingCount(mapping.mappingConfig)} mapped fields
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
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
                          <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            <span>{formatDate(mapping.createdAt)}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end space-x-2">
                            <Button
                              size="sm"
                              onClick={() => handleQuickApply(mapping)}
                            >
                              Quick Apply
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
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
