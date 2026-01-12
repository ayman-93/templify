import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ============================================================================
// Types
// ============================================================================

export interface SelectedTemplate {
  id: string;
  name: string;
  placeholders: string[];
  description?: string;
}

export interface SelectedMapping {
  id: string;
  name: string;
  mappingConfig: Record<string, string>;
  templateId: string;
  templateName: string;
  emailColumn?: string;
  phoneColumn?: string;
}

export interface SelectedExcel {
  id: string;
  name: string;
  columns: string[];
  rowCount: number;
  headerRowNumber: number;
}

export type CompatibilityStatus = 'ready' | 'incomplete' | 'incompatible';

export interface CompatibilityIssue {
  type: 'template_mismatch' | 'missing_columns' | 'incomplete';
  message: string;
  severity: 'error' | 'warning';
}

interface QuickApplyState {
  // Selections
  selectedTemplate: SelectedTemplate | null;
  selectedMapping: SelectedMapping | null;
  selectedExcel: SelectedExcel | null;

  // UI State
  isPanelOpen: boolean;
  isPanelMinimized: boolean;
}

interface QuickApplyActions {
  // Selection actions
  setTemplate: (template: SelectedTemplate | null) => void;
  setMapping: (mapping: SelectedMapping | null) => void;
  setExcel: (excel: SelectedExcel | null) => void;

  // Combined action for Quick Apply (mapping includes its template)
  setMappingWithTemplate: (mapping: SelectedMapping, template: SelectedTemplate) => void;

  // Clear actions
  clearAll: () => void;
  clearTemplate: () => void;
  clearMapping: () => void;
  clearExcel: () => void;

  // Panel controls
  togglePanel: () => void;
  minimizePanel: () => void;
  expandPanel: () => void;
  openPanel: () => void;
  closePanel: () => void;
}

type QuickApplyStore = QuickApplyState & QuickApplyActions;

// ============================================================================
// Initial State
// ============================================================================

const initialState: QuickApplyState = {
  selectedTemplate: null,
  selectedMapping: null,
  selectedExcel: null,
  isPanelOpen: false,
  isPanelMinimized: false,
};

// ============================================================================
// Store
// ============================================================================

export const useQuickApplyStore = create<QuickApplyStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      setTemplate: (template) =>
        set({
          selectedTemplate: template,
          isPanelOpen: true,
          isPanelMinimized: false,
        }),

      setMapping: (mapping) =>
        set({
          selectedMapping: mapping,
          isPanelOpen: true,
          isPanelMinimized: false,
        }),

      setExcel: (excel) =>
        set({
          selectedExcel: excel,
          isPanelOpen: true,
          isPanelMinimized: false,
        }),

      setMappingWithTemplate: (mapping, template) =>
        set({
          selectedMapping: mapping,
          selectedTemplate: template,
          isPanelOpen: true,
          isPanelMinimized: false,
        }),

      clearAll: () =>
        set({
          selectedTemplate: null,
          selectedMapping: null,
          selectedExcel: null,
        }),

      clearTemplate: () => {
        const state = get();
        // If mapping depends on this template, clear it too
        if (state.selectedMapping?.templateId === state.selectedTemplate?.id) {
          set({ selectedTemplate: null, selectedMapping: null });
        } else {
          set({ selectedTemplate: null });
        }
      },

      clearMapping: () => set({ selectedMapping: null }),

      clearExcel: () => set({ selectedExcel: null }),

      togglePanel: () => set((state) => ({ isPanelOpen: !state.isPanelOpen })),

      minimizePanel: () => set({ isPanelMinimized: true }),

      expandPanel: () => set({ isPanelMinimized: false }),

      openPanel: () => set({ isPanelOpen: true, isPanelMinimized: false }),

      closePanel: () => set({ isPanelOpen: false }),
    }),
    {
      name: 'templify-quick-apply',
      partialize: (state) => ({
        selectedTemplate: state.selectedTemplate,
        selectedMapping: state.selectedMapping,
        selectedExcel: state.selectedExcel,
      }),
    }
  )
);

// ============================================================================
// Selectors
// ============================================================================

export const selectHasSelections = (state: QuickApplyStore): boolean =>
  state.selectedTemplate !== null ||
  state.selectedMapping !== null ||
  state.selectedExcel !== null;

export const selectSelectionCount = (state: QuickApplyStore): number =>
  [state.selectedTemplate, state.selectedMapping, state.selectedExcel].filter(Boolean).length;

export const selectCompatibilityIssues = (state: QuickApplyStore): CompatibilityIssue[] => {
  const issues: CompatibilityIssue[] = [];
  const { selectedTemplate, selectedMapping, selectedExcel } = state;

  // Check template-mapping compatibility
  if (selectedTemplate && selectedMapping) {
    if (selectedMapping.templateId !== selectedTemplate.id) {
      issues.push({
        type: 'template_mismatch',
        message: 'quickApply.templateMismatch',
        severity: 'error',
      });
    }
  }

  // Check Excel columns vs mapping requirements
  if (selectedExcel && selectedMapping) {
    const requiredColumns = Object.values(selectedMapping.mappingConfig);
    const missingColumns = requiredColumns.filter((col) => !selectedExcel.columns.includes(col));
    if (missingColumns.length > 0) {
      issues.push({
        type: 'missing_columns',
        message: `quickApply.missingColumns`,
        severity: 'warning',
      });
    }
  }

  return issues;
};

export const selectMissingColumns = (state: QuickApplyStore): string[] => {
  const { selectedExcel, selectedMapping } = state;
  if (!selectedExcel || !selectedMapping) return [];

  const requiredColumns = Object.values(selectedMapping.mappingConfig);
  return requiredColumns.filter((col) => !selectedExcel.columns.includes(col));
};

export const selectCompatibilityStatus = (state: QuickApplyStore): CompatibilityStatus => {
  const { selectedTemplate, selectedMapping, selectedExcel } = state;

  // Need all three for "ready"
  if (!selectedTemplate || !selectedMapping || !selectedExcel) {
    return 'incomplete';
  }

  const issues = selectCompatibilityIssues(state);
  const hasErrors = issues.some((i) => i.severity === 'error');

  return hasErrors ? 'incompatible' : 'ready';
};

export const selectIsReadyToGenerate = (state: QuickApplyStore): boolean =>
  selectCompatibilityStatus(state) === 'ready';
