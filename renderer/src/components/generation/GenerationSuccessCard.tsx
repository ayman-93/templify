/**
 * Generation Success Card
 *
 * Component displaying successful generation results and actions.
 * Extracted from document-generator.tsx (lines 287-385)
 *
 * Following Clean Architecture:
 * - Presentation layer with store integration
 * - Result display and document management
 * - Download and reset actions
 */

'use client';

import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  CheckCircle2,
  Download,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Mail,
  MessageCircle,
} from 'lucide-react';
import { useDocumentGenerationStore, selectSuccessRate } from '@/store/document-generation.store';
import { DocumentList } from './DocumentList';
import { EmailSendDialog } from '@/components/email/EmailSendDialog';
import { WhatsAppSendDialog } from '@/components/whatsapp/WhatsAppSendDialog';

// ============================================================================
// Types
// ============================================================================

export interface GenerationSuccessCardProps {
  onDownloadAll: () => void;
  onReset: () => void;
  mapping: Record<string, string>;
  emailColumn?: string;
  phoneColumn?: string;
}

// ============================================================================
// Component
// ============================================================================

export function GenerationSuccessCard({
  onDownloadAll,
  onReset,
  mapping,
  emailColumn,
  phoneColumn,
}: GenerationSuccessCardProps) {
  // Get state from store using useShallow for optimal re-render performance
  const { jobId, generatedCount, errors, documents, showDocuments, toggleDocuments } =
    useDocumentGenerationStore(
      useShallow((state) => ({
        jobId: state.jobId,
        generatedCount: state.generatedCount,
        errors: state.errors,
        documents: state.documents,
        showDocuments: state.showDocuments,
        toggleDocuments: state.toggleDocuments,
      }))
    );
  const successRate = useDocumentGenerationStore(selectSuccessRate);

  // Email dialog state
  const [showEmailDialog, setShowEmailDialog] = useState(false);

  // WhatsApp dialog state
  const [showWhatsAppDialog, setShowWhatsAppDialog] = useState(false);

  return (
    <Card className="border-accent bg-accent">
      <CardHeader>
        <div className="flex items-center space-x-2">
          <CheckCircle2 className="h-6 w-6 text-primary" />
          <CardTitle className="text-accent-foreground dark:text-foreground">
            Generation Complete!
          </CardTitle>
        </div>
        <CardDescription className="text-muted-foreground">
          Your documents have been generated successfully
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Statistics Grid */}
        <div className="grid grid-cols-3 gap-4">
          {/* Total Generated */}
          <div className="text-center p-4 bg-card rounded-lg border">
            <p className="text-sm text-muted-foreground mb-1">Total Generated</p>
            <p className="text-3xl font-bold text-primary">{generatedCount}</p>
          </div>

          {/* Success Rate */}
          <div className="text-center p-4 bg-card rounded-lg border">
            <p className="text-sm text-muted-foreground mb-1">Success Rate</p>
            <p className="text-3xl font-bold text-primary">{successRate}%</p>
          </div>

          {/* Errors */}
          <div className="text-center p-4 bg-card rounded-lg border">
            <p className="text-sm text-muted-foreground mb-1">Errors</p>
            <p className="text-3xl font-bold text-red-600">{errors.length}</p>
          </div>
        </div>

        {/* Error List */}
        {errors.length > 0 && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <p className="font-medium mb-1">Some documents failed to generate:</p>
              <ul className="list-disc list-inside text-xs space-y-1">
                {errors.slice(0, 5).map((err, idx) => (
                  <li key={idx}>
                    Row {err.row}: {err.error}
                  </li>
                ))}
                {errors.length > 5 && (
                  <li className="text-muted-foreground">
                    ...and {errors.length - 5} more errors
                  </li>
                )}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {/* Action Buttons */}
        <div className="flex gap-3">
          <Button onClick={onDownloadAll} className="flex-1" size="lg">
            <Download className="h-4 w-4 mr-2" />
            Download All (ZIP)
          </Button>
          <Button
            onClick={() => setShowEmailDialog(true)}
            variant="outline"
            className="flex-1"
            size="lg"
          >
            <Mail className="h-4 w-4 mr-2" />
            Email Documents
          </Button>
          {phoneColumn && (
            <Button
              onClick={() => setShowWhatsAppDialog(true)}
              variant="outline"
              className="flex-1"
              size="lg"
            >
              <MessageCircle className="h-4 w-4 mr-2" />
              WhatsApp Documents
            </Button>
          )}
        </div>

        {/* Individual Documents Section */}
        {documents.length > 0 && (
          <div className="border-t pt-4">
            <Button
              variant="outline"
              onClick={toggleDocuments}
              className="w-full mb-4"
            >
              {showDocuments ? (
                <>
                  <ChevronUp className="h-4 w-4 mr-2" />
                  Hide Individual Documents
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4 mr-2" />
                  View Individual Documents ({documents.length})
                </>
              )}
            </Button>

            {showDocuments && jobId && (
              <DocumentList
                jobId={jobId}
                documents={documents}
                mapping={mapping}
                emailColumn={emailColumn}
              />
            )}
          </div>
        )}

        {/* Generate New Batch Button */}
        <Button variant="outline" onClick={onReset} className="w-full">
          Generate New Batch
        </Button>
      </CardContent>

      {/* Email Send Dialog */}
      {jobId && (
        <EmailSendDialog
          open={showEmailDialog}
          onOpenChange={setShowEmailDialog}
          jobId={jobId}
          mapping={mapping}
          documentCount={documents.length}
          preselectedEmailColumn={emailColumn}
          sampleRowData={documents[0]?.rowData}
        />
      )}

      {/* WhatsApp Send Dialog */}
      {jobId && (
        <WhatsAppSendDialog
          open={showWhatsAppDialog}
          onOpenChange={setShowWhatsAppDialog}
          jobId={jobId}
          mapping={mapping}
          documentCount={documents.length}
          preselectedPhoneColumn={phoneColumn}
          sampleRowData={documents[0]?.rowData}
        />
      )}
    </Card>
  );
}
