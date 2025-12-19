import { IExcelParser, ExcelParseResult } from '@shared/core/interfaces/file-processor.interface';
import { FileProcessingError } from '@shared/shared/errors/app-error';
import * as excelLib from '@shared/lib/excel-parser';

/**
 * Excel Parser Adapter
 * Wraps existing excel-parser library to implement interface
 */
export class ExcelParserAdapter implements IExcelParser {
  async parse(
    filePath: string,
    sheetIndex: number = 0,
    headerRowNumber: number = 1
  ): Promise<ExcelParseResult> {
    try {
      const result = await excelLib.parseExcelFile(
        filePath,
        sheetIndex,
        headerRowNumber
      );

      return {
        success: result.success,
        columns: result.columns || [],
        rows: result.rows || [],
        rowCount: result.rowCount || 0,
        sheetName: 'Sheet1', // Default sheet name as lib doesn't provide it
        error: result.error,
      };
    } catch (error) {
      return {
        success: false,
        columns: [],
        rows: [],
        rowCount: 0,
        sheetName: '',
        error: error instanceof Error ? error.message : 'Failed to parse Excel file',
      };
    }
  }

  async getSheetNames(filePath: string): Promise<string[]> {
    try {
      // This would require adding a function to excel-parser.ts
      // For now, return a default
      return ['Sheet1'];
    } catch (error) {
      throw new FileProcessingError(
        'Failed to get sheet names',
        filePath,
        error instanceof Error ? error : undefined
      );
    }
  }

  async validate(filePath: string): Promise<boolean> {
    try {
      const result = await this.parse(filePath);
      return result.success;
    } catch (_error) {
      return false;
    }
  }
}
