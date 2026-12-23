import { History, RotateCcw, Trash2 } from 'lucide-react';
import type { CreativeProject } from '../../types/studio';
import { formatRelativeDate } from '../../utils/id';

interface HistoryVersionPanelProps {
  project: CreativeProject;
  onRestoreVersion: (versionId: string) => void;
  onRemoveOp: (opId: string) => void;
  onRevertOriginal: () => void;
}

export function HistoryVersionPanel({
  project,
  onRestoreVersion,
  onRemoveOp,
  onRevertOriginal,
}: HistoryVersionPanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
          <History className="w-3.5 h-3.5 text-[#3B82F6]" />
          <span>Versions & History</span>
        </div>
        <button
          type="button"
          onClick={onRevertOriginal}
          className="inline-flex items-center gap-1 text-[11px] text-[#9FB0C9] hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" /> Reset edits
        </button>
      </div>

      {/* Snapshots */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-[#7F92B0]">Saved Snapshots</p>
        {project.versions.length === 0 ? (
          <p className="text-[11px] text-[#7F92B0]">Snapshots are recorded automatically after each AI prompt.</p>
        ) : (
          project.versions.map((ver) => (
            <div
              key={ver.id}
              className="rounded-lg bg-[#060A12] border border-[#1C2A45] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0">
                <p className="text-[#F8FAFC] font-medium truncate">{ver.label}</p>
                <p className="text-[10px] text-[#7F92B0]">{formatRelativeDate(ver.timestamp)}</p>
              </div>
              <button
                type="button"
                onClick={() => onRestoreVersion(ver.id)}
                className="px-2 py-1 rounded bg-[#111A2D] hover:bg-[#16223A] text-[#60A5FA] text-[10px] font-medium cursor-pointer shrink-0"
              >
                Restore
              </button>
            </div>
          ))
        )}
      </div>

      {/* Operation log */}
      <div className="space-y-1.5 pt-2 border-t border-[#1C2A45]">
        <p className="text-[11px] font-medium text-[#7F92B0]">Operation Log ({project.history.length})</p>
        {project.history.length === 0 ? (
          <p className="text-[11px] text-[#7F92B0]">No editing operations recorded yet.</p>
        ) : (
          project.history.map((op) => (
            <div
              key={op.id}
              className="rounded-lg bg-[#060A12] border border-[#1C2A45] px-2.5 py-2 flex items-start justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0">
                <p className="text-[#F8FAFC] font-medium truncate">{op.label}</p>
                <p className="text-[10px] text-[#7F92B0]">
                  {op.status === 'applied' ? 'Applied' : op.status === 'skipped' ? 'Needs setup' : 'Failed'} · {op.executor.replace('_', ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemoveOp(op.id)}
                aria-label="Remove log entry"
                className="p-0.5 text-[#7F92B0] hover:text-rose-400 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
