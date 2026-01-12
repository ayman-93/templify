import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import fs from 'fs';
import pLimit from 'p-limit';

// Default concurrency for parallel document generation
const DEFAULT_DOCX_CONCURRENCY = 6;

export interface PlaceholderExtractionResult {
  placeholders: string[];
  success: boolean;
  error?: string;
}

/**
 * Extract placeholders from a .docx template file
 * Supports docxtemplater format: {placeholder}
 */
export async function extractPlaceholders(
  filePath: string
): Promise<PlaceholderExtractionResult> {
  try {
    const content = fs.readFileSync(filePath, 'binary');
    const zip = new PizZip(content);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    // Get all tags (placeholders) from the document
    // Docxtemplater uses single braces: {placeholder}
    const tags = doc.getFullText().match(/\{([^}]+)\}/g) || [];

    // Extract unique placeholder names
    const placeholders = Array.from(
      new Set(
        tags.map((tag) => tag.replace(/[{}]/g, '').trim())
      )
    );

    return {
      placeholders,
      success: true,
    };
  } catch (error) {
    return {
      placeholders: [],
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export interface DocumentGenerationOptions {
  templatePath: string;
  // Template data can contain any value type from Excel cells (strings, numbers, dates, etc.)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
  outputPath: string;
}

/**
 * Generate a document by replacing placeholders with data
 */
export async function generateDocument(
  options: DocumentGenerationOptions
): Promise<{ success: boolean; error?: string }> {
  try {
    const { templatePath, data, outputPath } = options;

    // Read the template file
    const content = fs.readFileSync(templatePath, 'binary');
    const zip = new PizZip(content);

    // Create docxtemplater instance
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => '', // Replace null/undefined with empty string
    });

    // Set the template data
    doc.render(data);

    // Generate the output
    const buffer = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });

    // Ensure output directory exists
    const outputDir = outputPath.substring(0, outputPath.lastIndexOf('/'));
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Write the generated document
    fs.writeFileSync(outputPath, buffer);

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Generate multiple documents from an array of data rows with parallel processing
 */
export async function generateDocuments(
  templatePath: string,
  // Excel row data with dynamic column names and mixed value types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dataRows: Record<string, any>[],
  outputDir: string,
  fileNameTemplate: string = 'document_{{index}}.docx',
  onProgress?: (current: number, total: number) => Promise<void>,
  concurrency: number = DEFAULT_DOCX_CONCURRENCY
): Promise<{
  success: boolean;
  generatedFiles: string[];
  errors: Array<{ row: number; error: string }>;
}> {
  const generatedFiles: string[] = [];
  const errors: Array<{ row: number; error: string }> = [];
  let completedCount = 0;

  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Pre-read template once for efficiency (all docs use same template)
  const templateContent = fs.readFileSync(templatePath, 'binary');

  // Use p-limit for controlled parallel execution
  const limit = pLimit(concurrency);

  // Create all generation promises
  const generationPromises = dataRows.map((data, i) =>
    limit(async () => {
      // Generate filename
      let fileName = fileNameTemplate;
      fileName = fileName.replace('{{index}}', String(i + 1));

      // Replace any placeholders in filename with data
      Object.keys(data).forEach((key) => {
        fileName = fileName.replace(
          new RegExp(`\\{\\{${key}\\}\\}`, 'g'),
          String(data[key] || '')
        );
      });

      const outputPath = `${outputDir}/${fileName}`;

      try {
        // Use cached template content
        const zip = new PizZip(templateContent);
        const doc = new Docxtemplater(zip, {
          paragraphLoop: true,
          linebreaks: true,
          nullGetter: () => '',
        });

        doc.render(data);

        const buffer = doc.getZip().generate({
          type: 'nodebuffer',
          compression: 'DEFLATE',
        });

        fs.writeFileSync(outputPath, buffer);
        generatedFiles.push(outputPath);
      } catch (error) {
        errors.push({
          row: i + 1,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }

      // Update progress
      completedCount++;
      if (onProgress) {
        await onProgress(completedCount, dataRows.length);
      }
    })
  );

  // Wait for all documents to complete
  await Promise.allSettled(generationPromises);

  return {
    success: errors.length === 0,
    generatedFiles,
    errors,
  };
}

/**
 * Validate that all required placeholders have corresponding data
 */
export function validatePlaceholderMapping(
  placeholders: string[],
  mapping: Record<string, string>,
  excelColumns: string[]
): {
  valid: boolean;
  missingPlaceholders: string[];
  invalidColumns: string[];
} {
  const missingPlaceholders: string[] = [];
  const invalidColumns: string[] = [];

  placeholders.forEach((placeholder) => {
    if (!mapping[placeholder]) {
      missingPlaceholders.push(placeholder);
    } else if (!excelColumns.includes(mapping[placeholder])) {
      invalidColumns.push(mapping[placeholder]);
    }
  });

  return {
    valid: missingPlaceholders.length === 0 && invalidColumns.length === 0,
    missingPlaceholders,
    invalidColumns,
  };
}
