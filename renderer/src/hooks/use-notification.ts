/**
 * Notification Hook
 *
 * Custom hook providing a unified notification API using Sonner toast.
 * Centralizes all user-facing notifications for consistent UX.
 *
 * Features:
 * - Type-safe notification methods (success, error, warning, info, loading)
 * - Promise-based notifications for async operations
 * - Configurable options (duration, action buttons)
 * - Dismissible notifications
 *
 * @example
 * ```typescript
 * const { success, error, promise } = useNotification();
 *
 * // Simple notifications
 * success('Document generated successfully!');
 * error('Failed to upload file');
 *
 * // Promise-based notification
 * promise(
 *   uploadFile(),
 *   {
 *     loading: 'Uploading...',
 *     success: 'File uploaded!',
 *     error: 'Upload failed',
 *   }
 * );
 * ```
 */

import { useCallback } from 'react';
import { toast, type ExternalToast } from 'sonner';

// ============================================================================
// Types
// ============================================================================

export interface NotificationOptions extends ExternalToast {
  /** Duration in milliseconds (default: 4000) */
  duration?: number;
}

export interface PromiseNotificationMessages<T> {
  loading: string;
  success: string | ((data: T) => string);
  error: string | ((error: Error) => string);
}

export interface UseNotificationReturn {
  /** Show success notification */
  success: (message: string, options?: NotificationOptions) => string | number;
  /** Show error notification */
  error: (message: string, options?: NotificationOptions) => string | number;
  /** Show warning notification */
  warning: (message: string, options?: NotificationOptions) => string | number;
  /** Show info notification */
  info: (message: string, options?: NotificationOptions) => string | number;
  /** Show loading notification (returns toast ID for dismissal) */
  loading: (message: string, options?: NotificationOptions) => string | number;
  /** Show promise-based notification (loading → success/error) */
  promise: <T>(
    promise: Promise<T>,
    messages: PromiseNotificationMessages<T>,
    options?: NotificationOptions
  ) => Promise<T>;
  /** Dismiss a specific notification by ID */
  dismiss: (toastId?: string | number) => void;
  /** Dismiss all notifications */
  dismissAll: () => void;
}

// ============================================================================
// Hook Implementation
// ============================================================================

/**
 * Hook for displaying user notifications
 *
 * @returns Notification methods for various notification types
 *
 * @example
 * ```typescript
 * function MyComponent() {
 *   const notify = useNotification();
 *
 *   const handleSave = async () => {
 *     try {
 *       await saveData();
 *       notify.success('Changes saved successfully!');
 *     } catch (err) {
 *       notify.error('Failed to save changes');
 *     }
 *   };
 *
 *   return <button onClick={handleSave}>Save</button>;
 * }
 * ```
 */
export function useNotification(): UseNotificationReturn {
  /**
   * Show success notification
   */
  const success = useCallback(
    (message: string, options?: NotificationOptions): string | number => {
      return toast.success(message, {
        duration: 4000,
        ...options,
      });
    },
    []
  );

  /**
   * Show error notification
   */
  const error = useCallback(
    (message: string, options?: NotificationOptions): string | number => {
      return toast.error(message, {
        duration: 6000, // Errors stay longer
        ...options,
      });
    },
    []
  );

  /**
   * Show warning notification
   */
  const warning = useCallback(
    (message: string, options?: NotificationOptions): string | number => {
      return toast.warning(message, {
        duration: 5000,
        ...options,
      });
    },
    []
  );

  /**
   * Show info notification
   */
  const info = useCallback(
    (message: string, options?: NotificationOptions): string | number => {
      return toast.info(message, {
        duration: 4000,
        ...options,
      });
    },
    []
  );

  /**
   * Show loading notification
   * Returns toast ID that can be used to dismiss or update the notification
   */
  const loading = useCallback(
    (message: string, options?: NotificationOptions): string | number => {
      return toast.loading(message, {
        duration: Infinity, // Loading stays until dismissed
        ...options,
      });
    },
    []
  );

  /**
   * Show promise-based notification
   * Automatically transitions from loading → success or error
   */
  const promiseNotification = useCallback(
    async <T,>(
      promiseToWatch: Promise<T>,
      messages: PromiseNotificationMessages<T>,
      options?: NotificationOptions
    ): Promise<T> => {
      toast.promise(promiseToWatch, {
        loading: messages.loading,
        success: messages.success,
        error: messages.error,
        ...options,
      });
      return promiseToWatch;
    },
    []
  );

  /**
   * Dismiss a specific notification by ID
   */
  const dismiss = useCallback((toastId?: string | number): void => {
    toast.dismiss(toastId);
  }, []);

  /**
   * Dismiss all notifications
   */
  const dismissAll = useCallback((): void => {
    toast.dismiss();
  }, []);

  return {
    success,
    error,
    warning,
    info,
    loading,
    promise: promiseNotification,
    dismiss,
    dismissAll,
  };
}

// ============================================================================
// Standalone Functions (for non-component use)
// ============================================================================

/**
 * Standalone notification functions for use outside React components
 *
 * @example
 * ```typescript
 * import { notify } from '@/hooks/use-notification';
 *
 * // In an API handler or utility function
 * notify.success('Operation completed');
 * ```
 */
export const notify = {
  success: (message: string, options?: NotificationOptions) =>
    toast.success(message, { duration: 4000, ...options }),

  error: (message: string, options?: NotificationOptions) =>
    toast.error(message, { duration: 6000, ...options }),

  warning: (message: string, options?: NotificationOptions) =>
    toast.warning(message, { duration: 5000, ...options }),

  info: (message: string, options?: NotificationOptions) =>
    toast.info(message, { duration: 4000, ...options }),

  loading: (message: string, options?: NotificationOptions) =>
    toast.loading(message, { duration: Infinity, ...options }),

  dismiss: (toastId?: string | number) => toast.dismiss(toastId),

  dismissAll: () => toast.dismiss(),
} as const;
