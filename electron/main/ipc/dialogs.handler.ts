/**
 * Dialogs IPC Handler
 * Native file dialog operations
 *
 * Channels:
 * - dialog:open - Show open file/folder dialog
 * - dialog:save - Show save file dialog
 */
import { ipcMain, dialog, BrowserWindow } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { getMainWindow } from '../window';
import { loggers } from '../../../shared/shared/utils/logger';

const logger = loggers.ipc;

// Types for dialog options
interface OpenDialogOptions {
  title?: string;
  defaultPath?: string;
  buttonLabel?: string;
  filters?: { name: string; extensions: string[] }[];
  properties?: Array<
    | 'openFile'
    | 'openDirectory'
    | 'multiSelections'
    | 'showHiddenFiles'
    | 'createDirectory'
    | 'promptToCreate'
    | 'noResolveAliases'
    | 'treatPackageAsDirectory'
    | 'dontAddToRecent'
  >;
}

interface SaveDialogOptions {
  title?: string;
  defaultPath?: string;
  buttonLabel?: string;
  filters?: { name: string; extensions: string[] }[];
  properties?: Array<
    | 'showHiddenFiles'
    | 'createDirectory'
    | 'treatPackageAsDirectory'
    | 'showOverwriteConfirmation'
    | 'dontAddToRecent'
  >;
}

/**
 * Register dialog IPC handlers
 */
export function registerDialogHandlers(): void {
  logger.info('Registering dialog handlers...');

  /**
   * dialog:open - Show open file/folder dialog
   */
  ipcMain.handle('dialog:open', async (_event, options: OpenDialogOptions = {}) => {
    try {
      const mainWindow = getMainWindow();

      const result = await dialog.showOpenDialog(
        mainWindow as BrowserWindow,
        {
          title: options.title || 'Open File',
          defaultPath: options.defaultPath,
          buttonLabel: options.buttonLabel || 'Open',
          filters: options.filters || [
            { name: 'All Files', extensions: ['*'] },
          ],
          properties: options.properties || ['openFile'],
        }
      );

      if (result.canceled) {
        return ipcSuccess({ canceled: true, filePaths: [] });
      }

      return ipcSuccess({
        canceled: false,
        filePaths: result.filePaths,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  /**
   * dialog:save - Show save file dialog
   */
  ipcMain.handle('dialog:save', async (_event, options: SaveDialogOptions = {}) => {
    try {
      const mainWindow = getMainWindow();

      const result = await dialog.showSaveDialog(
        mainWindow as BrowserWindow,
        {
          title: options.title || 'Save File',
          defaultPath: options.defaultPath,
          buttonLabel: options.buttonLabel || 'Save',
          filters: options.filters || [
            { name: 'All Files', extensions: ['*'] },
          ],
          properties: options.properties,
        }
      );

      if (result.canceled) {
        return ipcSuccess({ canceled: true, filePath: null });
      }

      return ipcSuccess({
        canceled: false,
        filePath: result.filePath,
      });
    } catch (error) {
      return ipcError(error);
    }
  });

  logger.info('Dialog handlers registered');
}
