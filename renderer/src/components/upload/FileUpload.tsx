'use client';

import { useCallback, useState } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Upload, File, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { useNotification } from '@/hooks/use-notification';

interface FileUploadProps {
  accept?: Record<string, string[]>;
  maxSize?: number;
  onFileSelect: (file: File) => void;
  onFileRemove?: () => void;
  label?: string;
  description?: string;
  uploadedFile?: File | null;
  isUploading?: boolean;
  uploadProgress?: number;
  error?: string;
}

export function FileUpload({
  accept,
  maxSize = 10 * 1024 * 1024, // 10MB default
  onFileSelect,
  onFileRemove,
  label = 'Upload File',
  description = 'Drag and drop your file here or click to browse',
  uploadedFile,
  isUploading = false,
  uploadProgress = 0,
  error,
}: FileUploadProps) {
  const [localError, setLocalError] = useState<string>('');
  const { error: showErrorToast } = useNotification();

  const onDrop = useCallback(
    (acceptedFiles: File[], rejectedFiles: FileRejection[]) => {
      setLocalError('');

      if (rejectedFiles.length > 0) {
        const rejection = rejectedFiles[0];
        let errorMsg: string;

        if (rejection.errors[0]?.code === 'file-too-large') {
          errorMsg = `File is too large. Maximum size is ${(maxSize / 1024 / 1024).toFixed(0)}MB`;
        } else if (rejection.errors[0]?.code === 'file-invalid-type') {
          errorMsg = 'Invalid file type. Please upload the correct file format.';
        } else {
          errorMsg = 'File upload failed. Please try again.';
        }

        // Show both inline error and toast notification
        setLocalError(errorMsg);
        showErrorToast(errorMsg);
        return;
      }

      if (acceptedFiles.length > 0) {
        onFileSelect(acceptedFiles[0]);
      }
    },
    [maxSize, onFileSelect, showErrorToast]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept,
    maxSize,
    multiple: false,
  });

  const displayError = error || localError;

  return (
    <div className="space-y-2">
      {label && (
        <label className="text-sm font-semibold leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
          {label}
        </label>
      )}

      {!uploadedFile ? (
        <Card
          {...getRootProps()}
          className={`border-2 border-dashed cursor-pointer transition-all duration-300 hover:shadow-xl hover:shadow-purple-500/30 hover:-translate-y-0.5 ${
            isDragActive
              ? 'border-purple-500 bg-purple-50'
              : 'border-purple-200 hover:border-purple-400'
          } ${displayError ? 'border-red-500 bg-red-50' : ''}`}
        >
          <input {...getInputProps()} />
          <div className="flex flex-col items-center justify-center py-12 px-6">
            <div className={`rounded-full p-4 mb-4 ${
              isDragActive ? 'bg-gradient-to-r from-purple-500 to-indigo-500' : 'bg-gradient-to-r from-purple-100 to-indigo-100'
            }`}>
              <Upload
                className={`h-8 w-8 ${
                  isDragActive ? 'text-white' : 'text-purple-600'
                }`}
              />
            </div>
            <p className={`text-sm font-semibold mb-1 ${
              isDragActive ? 'text-purple-900 dark:text-purple-100' : 'text-foreground'
            }`}>
              {isDragActive ? 'Drop file here' : description}
            </p>
            <p className="text-xs text-foreground/90 font-medium">
              Maximum file size: {(maxSize / 1024 / 1024).toFixed(0)}MB
            </p>
          </div>
        </Card>
      ) : (
        <Card className="p-4 border-2 border-purple-100 transition-all duration-300 hover:shadow-xl hover:shadow-purple-500/30 hover:-translate-y-0.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3 flex-1">
              <div className="rounded-full p-2 bg-gradient-to-r from-cyan-100 to-blue-100">
                <File className="h-6 w-6 text-cyan-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-foreground truncate">
                  {uploadedFile.name}
                </p>
                <p className="text-xs text-foreground/90 font-medium">
                  {(uploadedFile.size / 1024).toFixed(2)} KB
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              {isUploading ? (
                <Badge variant="secondary" className="bg-gradient-to-r from-purple-100 to-indigo-100 text-purple-700 border-purple-200">Uploading...</Badge>
              ) : (
                <Badge variant="default" className="bg-gradient-to-r from-emerald-500 to-green-500 border-0">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Ready
                </Badge>
              )}
              {onFileRemove && !isUploading && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onFileRemove}
                  className="h-8 w-8 p-0 hover:bg-red-50 hover:text-red-600 transition-colors"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {isUploading && (
            <div className="mt-3">
              <Progress value={uploadProgress} className="h-2" />
              <p className="text-xs text-purple-600 font-medium mt-1">
                {uploadProgress}% uploaded
              </p>
            </div>
          )}
        </Card>
      )}

      {displayError && (
        <div className="flex items-center space-x-2 text-red-600 text-sm">
          <AlertCircle className="h-4 w-4" />
          <span>{displayError}</span>
        </div>
      )}
    </div>
  );
}
