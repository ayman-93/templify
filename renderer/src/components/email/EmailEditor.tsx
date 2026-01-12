/**
 * Email Editor Component
 *
 * Rich text editor with side-by-side preview for email composition.
 * Supports markdown-lite formatting and placeholder substitution.
 */

'use client';

import { useRef, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bold,
  Italic,
  Underline,
  Link2,
  List,
  Info,
} from 'lucide-react';

// ============================================================================
// Types
// ============================================================================

export interface EmailEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  placeholders: string[]; // Available placeholders to insert
  sampleData?: Record<string, unknown>; // Sample data for preview substitution
  minRows?: number;
}

// ============================================================================
// Markdown-lite to HTML Conversion
// ============================================================================

/**
 * Convert markdown-lite syntax to HTML for preview
 * Supports: **bold**, *italic*, __underline__, [link](url), - list items
 */
function markdownToHtml(text: string): string {
  const html = text
    // Escape HTML entities first
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // Bold: **text**
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    // Italic: *text* (but not inside bold markers)
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
    // Underline: __text__
    .replace(/__([^_]+)__/g, '<u>$1</u>')
    // Links: [text](url)
    .replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2" style="color: #2563eb; text-decoration: underline;">$1</a>'
    )
    // Line breaks
    .replace(/\n/g, '<br>\n');

  // Process list items: lines starting with "- "
  const lines = html.split('<br>\n');
  let inList = false;
  const processedLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('- ')) {
      if (!inList) {
        processedLines.push('<ul style="margin: 0.5em 0; padding-left: 1.5em;">');
        inList = true;
      }
      processedLines.push(`<li>${line.substring(2)}</li>`);
    } else {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      processedLines.push(line);
    }
  }

  if (inList) {
    processedLines.push('</ul>');
  }

  return processedLines.join('<br>\n');
}

/**
 * Substitute placeholders with sample data values
 */
function substitutePlaceholders(
  text: string,
  data: Record<string, unknown>
): string {
  let result = text;

  // Replace {placeholder} with values from data
  for (const [key, value] of Object.entries(data)) {
    const placeholder = new RegExp(`\\{${key}\\}`, 'g');
    result = result.replace(placeholder, String(value ?? ''));
  }

  return result;
}

// ============================================================================
// Component
// ============================================================================

export function EmailEditor({
  value,
  onChange,
  placeholder,
  placeholders,
  sampleData = {},
  minRows = 8,
}: EmailEditorProps) {
  const { t } = useTranslation();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const actualPlaceholder = placeholder || t('email.messagePlaceholder');

  // Insert formatting around selected text or at cursor
  const insertFormatting = useCallback(
    (prefix: string, suffix: string = prefix) => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selectedText = value.substring(start, end);

      let newText: string;
      let newCursorPos: number;

      if (selectedText) {
        // Wrap selected text
        newText =
          value.substring(0, start) +
          prefix +
          selectedText +
          suffix +
          value.substring(end);
        newCursorPos = start + prefix.length + selectedText.length + suffix.length;
      } else {
        // Insert at cursor with placeholder
        const placeholderText = 'text';
        newText =
          value.substring(0, start) +
          prefix +
          placeholderText +
          suffix +
          value.substring(end);
        newCursorPos = start + prefix.length + placeholderText.length;
      }

      onChange(newText);

      // Restore focus and selection
      setTimeout(() => {
        textarea.focus();
        if (selectedText) {
          textarea.setSelectionRange(newCursorPos, newCursorPos);
        } else {
          // Select the placeholder text for easy replacement
          textarea.setSelectionRange(
            start + prefix.length,
            start + prefix.length + 4
          );
        }
      }, 0);
    },
    [value, onChange]
  );

  const insertPlaceholder = useCallback(
    (placeholderName: string) => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const placeholderText = `{${placeholderName}}`;
      const newText =
        value.substring(0, start) + placeholderText + value.substring(start);

      onChange(newText);

      setTimeout(() => {
        textarea.focus();
        const newPos = start + placeholderText.length;
        textarea.setSelectionRange(newPos, newPos);
      }, 0);
    },
    [value, onChange]
  );

  const insertLink = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = value.substring(start, end);

    const linkText = selectedText || 'link text';
    const newText =
      value.substring(0, start) +
      `[${linkText}](https://example.com)` +
      value.substring(end);

    onChange(newText);

    setTimeout(() => {
      textarea.focus();
      // Select the URL for easy replacement
      const urlStart = start + linkText.length + 3;
      const urlEnd = urlStart + 'https://example.com'.length;
      textarea.setSelectionRange(urlStart, urlEnd);
    }, 0);
  }, [value, onChange]);

  const insertListItem = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    // Add newline if not at start and not already on a new line
    const needsNewline = start > 0 && value[start - 1] !== '\n';
    const prefix = needsNewline ? '\n- ' : '- ';
    const newText =
      value.substring(0, start) + prefix + 'list item' + value.substring(start);

    onChange(newText);

    setTimeout(() => {
      textarea.focus();
      const itemStart = start + prefix.length;
      const itemEnd = itemStart + 'list item'.length;
      textarea.setSelectionRange(itemStart, itemEnd);
    }, 0);
  }, [value, onChange]);

  // Generate preview HTML
  const previewHtml = useMemo(() => {
    if (!value.trim()) {
      return '<span style="color: #9ca3af; font-style: italic;">Preview will appear here...</span>';
    }
    // First substitute placeholders, then convert to HTML
    const withPlaceholders = substitutePlaceholders(value, sampleData);
    return markdownToHtml(withPlaceholders);
  }, [value, sampleData]);

  // Check if we have sample data for preview
  const hasSampleData = Object.keys(sampleData).length > 0;

  return (
    <div className="border rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-1 p-2 bg-muted/50 border-b flex-wrap">
        {/* Formatting Buttons */}
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => insertFormatting('**')}
            title={t('email.bold')}
          >
            <Bold className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => insertFormatting('*')}
            title={t('email.italic')}
          >
            <Italic className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => insertFormatting('__')}
            title={t('email.underline')}
          >
            <Underline className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={insertLink}
            title={t('email.link')}
          >
            <Link2 className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={insertListItem}
            title={t('email.listItem')}
          >
            <List className="h-4 w-4" />
          </Button>
        </div>

        {/* Separator */}
        <div className="h-6 w-px bg-border mx-2" />

        {/* Placeholder Badges */}
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-xs text-muted-foreground me-1">{t('email.insertPlaceholder')}</span>
          {placeholders.slice(0, 6).map((p) => (
            <Badge
              key={p}
              variant="outline"
              className="cursor-pointer hover:bg-accent text-xs py-0.5"
              onClick={() => insertPlaceholder(p)}
            >
              {'{' + p + '}'}
            </Badge>
          ))}
          {placeholders.length > 6 && (
            <span className="text-xs text-muted-foreground">
              {t('common.plusMore', { count: placeholders.length - 6 })}
            </span>
          )}
        </div>
      </div>

      {/* Editor + Preview Split View */}
      <div className="grid grid-cols-2 divide-x min-h-[200px]">
        {/* Editor Pane */}
        <div className="relative">
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={actualPlaceholder}
            className="border-0 rounded-none resize-none focus-visible:ring-0 focus-visible:ring-offset-0 min-h-[200px] font-mono text-sm"
            style={{ minHeight: `${minRows * 1.5}rem` }}
          />
          <div className="absolute bottom-2 start-2">
            <span className="text-xs text-muted-foreground bg-background px-1">
              {t('email.write')}
            </span>
          </div>
        </div>

        {/* Preview Pane */}
        <div className="relative bg-muted/30">
          <div
            className="p-3 text-sm overflow-auto"
            style={{ minHeight: `${minRows * 1.5}rem` }}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
          <div className="absolute bottom-2 start-2 flex items-center gap-2">
            <span className="text-xs text-muted-foreground bg-background px-1">
              {t('common.preview')}
            </span>
            {hasSampleData && (
              <div
                className="flex items-center gap-1 text-xs text-muted-foreground bg-background px-1"
                title={t('email.previewNote')}
              >
                <Info className="h-3 w-3" />
                <span>{t('email.usingSampleData')}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
