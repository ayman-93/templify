'use client';

import type { LucideIcon } from 'lucide-react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// ============================================================================
// Types
// ============================================================================

interface SelectionCardProps {
  icon: LucideIcon;
  label: string;
  selected: unknown | null;
  displayName?: string;
  subtitle?: string;
  onClear: () => void;
}

// ============================================================================
// Component
// ============================================================================

export function SelectionCard({
  icon: Icon,
  label,
  selected,
  displayName,
  subtitle,
  onClear,
}: SelectionCardProps) {
  const isSelected = selected !== null;

  return (
    <div
      className={cn(
        'flex items-center justify-between p-2 rounded-lg border transition-colors',
        isSelected ? 'bg-primary/5 border-primary/20' : 'bg-muted/50 border-dashed'
      )}
    >
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <div
          className={cn(
            'p-1.5 rounded',
            isSelected ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          {isSelected ? (
            <>
              <p className="text-sm font-medium truncate">{displayName}</p>
              {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{label}</p>
          )}
        </div>
      </div>
      {isSelected ? (
        <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={onClear}>
          <X className="h-3 w-3" />
        </Button>
      ) : (
        <div className="w-6 h-6 rounded-full border-2 border-dashed border-muted-foreground/30" />
      )}
    </div>
  );
}
