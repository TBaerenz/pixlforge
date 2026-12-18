import React from 'react';
import { Redo2, Undo2 } from 'lucide-react';
import { useDocumentStore } from '../../store/documentStore';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const HistoryPanel: React.FC = () => {
  const historyRevision = useDocumentStore((s) => s.historyRevision);
  const getHistorySnapshot = useDocumentStore((s) => s.getHistorySnapshot);
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);
  const jumpToHistory = useDocumentStore((s) => s.jumpToHistory);

  void historyRevision;
  const snapshot = getHistorySnapshot();

  return (
    <div className="flex flex-col h-full">
      <div className="px-2.5 py-2 border-b border-[#34343c] flex items-center justify-between bg-[#212126]">
        <span className="text-[11px] font-medium text-[#d4d4d8]">
          Protokoll ({snapshot.entries.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!snapshot.canUndo}
            onClick={undo}
            title="Rückgängig (Strg+Z)"
            className="p-1 rounded-sm bg-[#2a2a30] hover:bg-[#32323a] text-[#e4e4e7] disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!snapshot.canRedo}
            onClick={redo}
            title="Wiederholen (Strg+Shift+Z)"
            className="p-1 rounded-sm bg-[#2a2a30] hover:bg-[#32323a] text-[#e4e4e7] disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#2a2a30]">
        <button
          type="button"
          onClick={() => jumpToHistory(-1)}
          className={`w-full text-left px-3 py-1.5 text-[11px] flex items-center justify-between cursor-pointer ${
            snapshot.cursor === -1
              ? 'bg-[#3b82f6]/20 text-white font-medium'
              : 'text-[#a1a1aa] hover:bg-[#2a2a30] hover:text-white'
          }`}
        >
          <span>Dokument geöffnet (Ausgangszustand)</span>
        </button>

        {snapshot.entries.map((entry, index) => {
          const isCurrent = index === snapshot.cursor;
          const isFuture = index > snapshot.cursor;
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => jumpToHistory(index)}
              className={`w-full text-left px-3 py-1.5 text-[11px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                isCurrent
                  ? 'bg-[#3b82f6]/20 text-white font-medium'
                  : isFuture
                  ? 'text-[#71717a] hover:bg-[#2a2a30] hover:text-[#d4d4d8]'
                  : 'text-[#d4d4d8] hover:bg-[#2a2a30]'
              }`}
            >
              <span className="truncate">{entry.label}</span>
              <span className="font-mono-tabular text-[10px] text-[#71717a] shrink-0">
                {formatBytes(entry.byteSize)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="h-7 px-3 bg-[#1b1b1f] border-t border-[#34343c] flex items-center justify-between text-[10px] text-[#71717a] font-mono-tabular">
        <span>Snapshot-RAM</span>
        <span>{formatBytes(snapshot.totalBytes)}</span>
      </div>
    </div>
  );
};
