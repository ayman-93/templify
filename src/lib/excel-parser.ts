import * as XLSX from 'exceljs';
import fs from 'fs';

export interface ExcelParseResult {
  success: boolean;
  columns: string[];
  // Excel cells contain mixed types: strings, numbers, dates, formulas, rich text
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rows: Record<string, any>[];
  rowCount: number;
  error?: string;
}

/**
 * Parse an Excel file and extract columns and data
 */
export async function parseExcelFile(
  filePath: string,
  sheetIndex: number = 0,
  headerRowNumber: number = 1
): Promise<ExcelParseResult> {
  try {
    const workbook = new XLSX.Workbook();
    await workbook.xlsx.readFile(filePath);

    // Get the first worksheet (or specified sheet)
    const worksheet = workbook.worksheets[sheetIndex];

    if (!worksheet) {
      return {
        success: false,
        columns: [],
        rows: [],
        rowCount: 0,
        error: 'Worksheet not found',
      };
    }

    // Extract column headers from the specified header row
    const headerRow = worksheet.getRow(headerRowNumber);
    const columns: string[] = [];

    headerRow.eachCell((cell, _colNumber) => {
      const value = cell.value?.toString().trim();
      if (value) {
        columns.push(value);
      }
    });

    if (columns.length === 0) {
      return {
        success: false,
        columns: [],
        rows: [],
        rowCount: 0,
        error: `No column headers found in row ${headerRowNumber}`,
      };
    }

    // Extract data rows
    // Excel cells contain mixed types: strings, numbers, dates, formulas, rich text
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: Record<string, any>[] = [];

    worksheet.eachRow((row, rowNumber) => {
      // Skip rows before and including header row
      if (rowNumber <= headerRowNumber) return;

      // Dynamic column names from Excel header row
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rowData: Record<string, any> = {};
      let hasData = false;

      row.eachCell((cell, colNumber) => {
        const columnName = columns[colNumber - 1];
        if (columnName) {
          const value = cell.value;

          // Handle different cell value types (dates, formulas, rich text, hyperlinks)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          let parsedValue: any = value;

          if (value && typeof value === 'object') {
            // Handle dates
            if (value instanceof Date) {
              parsedValue = value.toISOString();
            }
            // Handle formulas - get the result
            else if ('result' in value) {
              parsedValue = value.result;
            }
            // Handle rich text
            else if ('richText' in value) {
              // ExcelJS rich text object structure is complex and untyped
              parsedValue = value.richText
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .map((rt: any) => rt.text)
                .join('');
            }
            // Handle hyperlinks
            else if ('text' in value) {
              parsedValue = value.text;
            }
          }

          rowData[columnName] = parsedValue;
          if (parsedValue !== null && parsedValue !== undefined && parsedValue !== '') {
            hasData = true;
          }
        }
      });

      // Only add rows that have at least one non-empty cell
      if (hasData) {
        rows.push(rowData);
      }
    });

    return {
      success: true,
      columns,
      rows,
      rowCount: rows.length,
    };
  } catch (error) {
    return {
      success: false,
      columns: [],
      rows: [],
      rowCount: 0,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Parse Excel file and return only preview data (first N rows)
 */
export async function parseExcelFilePreview(
  filePath: string,
  previewRows: number = 5,
  sheetIndex: number = 0,
  headerRowNumber: number = 1
): Promise<ExcelParseResult> {
  const result = await parseExcelFile(filePath, sheetIndex, headerRowNumber);

  if (result.success) {
    return {
      ...result,
      rows: result.rows.slice(0, previewRows),
    };
  }

  return result;
}

/**
 * Get list of sheet names from an Excel file
 */
export async function getExcelSheets(
  filePath: string
): Promise<{ success: boolean; sheets: string[]; error?: string }> {
  try {
    const workbook = new XLSX.Workbook();
    await workbook.xlsx.readFile(filePath);

    const sheets = workbook.worksheets.map((ws) => ws.name);

    return {
      success: true,
      sheets,
    };
  } catch (error) {
    return {
      success: false,
      sheets: [],
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Get preview of Excel rows (for header row selection)
 * Returns raw row data without assuming which row is the header
 */
export async function getExcelPreviewRows(
  filePath: string,
  rowCount: number = 20,
  sheetIndex: number = 0
): Promise<{
  success: boolean;
  // Preview cells contain raw Excel values of mixed types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rows: Array<{ rowNumber: number; cells: any[] }>;
  error?: string;
}> {
  try {
    const workbook = new XLSX.Workbook();
    await workbook.xlsx.readFile(filePath);

    const worksheet = workbook.worksheets[sheetIndex];

    if (!worksheet) {
      return {
        success: false,
        rows: [],
        error: 'Worksheet not found',
      };
    }

    // Preview rows with raw cell values of mixed types
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: Array<{ rowNumber: number; cells: any[] }> = [];
    let processedRows = 0;

    worksheet.eachRow((row, rowNumber) => {
      if (processedRows >= rowCount) return;

      // Array of mixed-type cell values
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cells: any[] = [];

      // Get all cells in the row, including empty ones
      const maxCol = row.cellCount;
      for (let colNum = 1; colNum <= maxCol; colNum++) {
        const cell = row.getCell(colNum);
        // Excel cell values can be strings, numbers, dates, formulas, rich text
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let cellValue: any = cell.value;

        // Handle different cell value types
        if (cellValue && typeof cellValue === 'object') {
          // Handle dates
          if (cellValue instanceof Date) {
            cellValue = cellValue.toLocaleDateString();
          }
          // Handle formulas - get the result
          else if ('result' in cellValue) {
            cellValue = cellValue.result;
          }
          // Handle rich text
          else if ('richText' in cellValue) {
            // ExcelJS rich text object structure is complex and untyped
            cellValue = cellValue.richText
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              .map((rt: any) => rt.text)
              .join('');
          }
          // Handle hyperlinks
          else if ('text' in cellValue) {
            cellValue = cellValue.text;
          }
        }

        cells.push(cellValue ?? '');
      }

      rows.push({ rowNumber, cells });
      processedRows++;
    });

    return {
      success: true,
      rows,
    };
  } catch (error) {
    return {
      success: false,
      rows: [],
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Validate Excel file structure
 */
export async function validateExcelFile(
  filePath: string
): Promise<{
  valid: boolean;
  error?: string;
  hasHeaders: boolean;
  rowCount: number;
  columnCount: number;
}> {
  try {
    if (!fs.existsSync(filePath)) {
      return {
        valid: false,
        error: 'File does not exist',
        hasHeaders: false,
        rowCount: 0,
        columnCount: 0,
      };
    }

    const result = await parseExcelFile(filePath);

    if (!result.success) {
      return {
        valid: false,
        error: result.error,
        hasHeaders: false,
        rowCount: 0,
        columnCount: 0,
      };
    }

    return {
      valid: true,
      hasHeaders: result.columns.length > 0,
      rowCount: result.rowCount,
      columnCount: result.columns.length,
    };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      hasHeaders: false,
      rowCount: 0,
      columnCount: 0,
    };
  }
}

/**
 * Map Excel data to template placeholders
 */
export function mapDataToPlaceholders(
  // Excel row with dynamic column names and mixed value types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  excelRow: Record<string, any>,
  mapping: Record<string, string>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Record<string, any> {
  // Mapped data preserves mixed value types from Excel
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mappedData: Record<string, any> = {};

  Object.entries(mapping).forEach(([placeholder, columnName]) => {
    mappedData[placeholder] = excelRow[columnName] ?? '';
  });

  return mappedData;
}
