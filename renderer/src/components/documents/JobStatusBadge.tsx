/**
 * Job Status Badge Component
 *
 * Displays job status with color-coded badges.
 */

import { Badge } from '@/components/ui/badge';
import type { JobStatus } from '@shared/types';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Ban,
  Pause,
} from 'lucide-react';

// =======================================================================
// Types
// ============================================================================

export interface JobStatusBadgeProps {
  status: JobStatus;
  className?: string;
}

// ============================================================================
// Component
// ============================================================================

export function JobStatusBadge({ status, className }: JobStatusBadgeProps) {
  const config = {
    COMPLETED: {
      label: 'Completed',
      variant: 'default' as const,
      icon: CheckCircle2,
      className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
    },
    FAILED: {
      label: 'Failed',
      variant: 'destructive' as const,
      icon: XCircle,
      className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
    },
    PROCESSING: {
      label: 'Processing',
      variant: 'secondary' as const,
      icon: Loader2,
      className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
    },
    PENDING: {
      label: 'Pending',
      variant: 'outline' as const,
      icon: Clock,
      className: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300',
    },
    PAUSED: {
      label: 'Paused',
      variant: 'outline' as const,
      icon: Pause,
      className: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300',
    },
    CANCELLED: {
      label: 'Cancelled',
      variant: 'outline' as const,
      icon: Ban,
      className: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300',
    },
  };

  const { label, icon: Icon, className: badgeClassName } = config[status];

  return (
    <Badge
      variant="outline"
      className={`${badgeClassName} ${className || ''} flex items-center gap-1 w-fit`}
    >
      <Icon className={`h-3 w-3 ${status === 'PROCESSING' ? 'animate-spin' : ''}`} />
      {label}
    </Badge>
  );
}
