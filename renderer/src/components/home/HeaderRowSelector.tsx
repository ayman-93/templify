import { Button } from "@/components/ui/button";
import type { ExcelPreviewState } from "@/hooks/use-home-page-state";

interface HeaderRowSelectorProps {
  excelPreview: ExcelPreviewState;
  selectedHeaderRow: number;
  onRowSelect: (row: number) => void;
  onConfirm: () => void;
  isUploading: boolean;
}

export function HeaderRowSelector({
  excelPreview,
  selectedHeaderRow,
  onRowSelect,
  onConfirm,
  isUploading,
}: HeaderRowSelectorProps) {
  return (
    <div className="mt-4 p-4 bg-muted border-2 border-border rounded-lg">
      <div className="mb-3">
        <p className="text-sm font-bold mb-1">Select Header Row</p>
        <p className="text-xs text-muted-foreground">
          Click on the row that contains your column names
        </p>
      </div>

      <div className="overflow-x-auto max-h-96 overflow-y-auto border border-border rounded">
        <table className="w-full text-xs">
          <tbody>
            {excelPreview.previewRows?.map((row) => (
              <tr
                key={row.rowNumber}
                onClick={() => onRowSelect(row.rowNumber)}
                className={`cursor-pointer transition-colors border-b border-border ${
                  selectedHeaderRow === row.rowNumber
                    ? "bg-accent font-semibold"
                    : "hover:bg-muted"
                }`}
              >
                <td className="px-2 py-1.5 font-mono bg-muted sticky left-0">
                  {row.rowNumber}
                </td>
                {row.cells.slice(0, 10).map((cell, idx: number) => (
                  <td key={idx} className="px-2 py-1.5 whitespace-nowrap">
                    {cell || (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Button
        onClick={onConfirm}
        disabled={isUploading}
        className="w-full mt-3 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-semibold shadow-lg"
      >
        {isUploading ? "Parsing..." : `Confirm Header Row ${selectedHeaderRow}`}
      </Button>
    </div>
  );
}
