/**
 * System IPC Handlers
 * Handles system-level queries like converter info
 */
import { ipcMain } from 'electron';
import { ipcSuccess, ipcError } from './index';
import { getActiveConverter, getAvailableConverters } from '../services/converter.service';
import { loggers } from '../../../shared/utils/logger';

const logger = loggers.ipc;

/**
 * Register system-related IPC handlers
 */
export function registerSystemHandlers(): void {
  logger.info('Registering system handlers...');

  /**
   * Get active PDF converter info
   * Returns the preferred converter (Word if available, otherwise LibreOffice)
   */
  ipcMain.handle('system:getConverterInfo', async () => {
    try {
      const converter = getActiveConverter();
      logger.debug('Returning converter info', { type: converter.type });
      return ipcSuccess(converter);
    } catch (error) {
      logger.error('Failed to get converter info', { error });
      return ipcError(error);
    }
  });

  /**
   * Get all available converters
   * Returns info about all detected converters (Word and LibreOffice)
   */
  ipcMain.handle('system:getAvailableConverters', async () => {
    try {
      const converters = getAvailableConverters();
      logger.debug('Returning available converters', { count: converters.length });
      return ipcSuccess(converters);
    } catch (error) {
      logger.error('Failed to get available converters', { error });
      return ipcError(error);
    }
  });

  logger.info('System handlers registered');
}
