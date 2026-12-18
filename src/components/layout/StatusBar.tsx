import React from 'react';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';

export const StatusBar: React.FC = () => {
  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const zoom = useUIStore((s) => s.viewport.zoom);
  const cursorSample = useUIStore((s) => s.cursorSample);
  const webglActive = useUIStore((s) => s.webglActive);
  const statusNotification = useUIStore((s) => s.statusNotification);

  return (
    <footer className="h-6 bg-[#1b1b1f] border-t border-[#34343c] px-3 flex items-center justify-between text-[11px] text-[#a1a1aa] select-none shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-mono-tabular text-[#e4e4e7] whitespace-nowrap">
          {Math.round(zoom * 100)}%
        </span>
        {activeDoc && (
          <>
            <span className="text-[#52525e]">·</span>
            <span className="font-mono-tabular whitespace-nowrap">
              {activeDoc.width} × {activeDoc.height} px
            </span>
            <span className="text-[#52525e]">·</span>
            <span className="whitespace-nowrap">
              {activeDoc.dpi} DPI · {activeDoc.bitDepth}-Bit {activeDoc.colorProfile}
            </span>
          </>
        )}
        {statusNotification && (
          <>
            <span className="text-[#52525e]">·</span>
            <span className="text-[#93c5fd] truncate">{statusNotification}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0 font-mono-tabular">
        {cursorSample.inside ? (
          <span>
            X: {cursorSample.x} Y: {cursorSample.y}
          </span>
        ) : (
          <span>X: — Y: —</span>
        )}
        <span className="text-[#52525e]">·</span>
        <span className="font-sans whitespace-nowrap">
          {webglActive ? 'WebGL2 Compositor' : 'Canvas2D Fallback'}
        </span>
      </div>
    </footer>
  );
};
