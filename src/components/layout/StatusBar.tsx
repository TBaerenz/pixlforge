import React, { useEffect, useState } from 'react';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';

export const StatusBar: React.FC = () => {
  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const zoom = useUIStore((s) => s.viewport.zoom);
  const setViewport = useUIStore((s) => s.setViewport);
  const cursorSample = useUIStore((s) => s.cursorSample);
  const webglActive = useUIStore((s) => s.webglActive);
  const statusNotification = useUIStore((s) => s.statusNotification);

  const pct = Math.round(zoom * 100);
  const [zoomDraft, setZoomDraft] = useState(String(pct));

  useEffect(() => {
    setZoomDraft(String(pct));
  }, [pct]);

  const commitZoom = () => {
    const parsed = parseFloat(zoomDraft);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(5, Math.min(3200, parsed));
      setViewport({ zoom: clamped / 100 });
      setZoomDraft(String(Math.round(clamped)));
    } else {
      setZoomDraft(String(pct));
    }
  };

  return (
    <footer className="h-6 bg-[#1b1b1f] border-t border-[#34343c] px-3 flex items-center justify-between text-[11px] text-[#a1a1aa] select-none shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center bg-[#141416] border border-[#34343c] rounded-sm px-1">
          <input
            type="number"
            aria-label="Statusleiste Zoom Prozent"
            min={5}
            max={3200}
            value={zoomDraft}
            onChange={(e) => setZoomDraft(e.target.value)}
            onBlur={commitZoom}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitZoom();
                e.currentTarget.blur();
              }
            }}
            className="w-10 bg-transparent font-mono-tabular text-[#e4e4e7] text-right outline-none"
          />
          <span className="text-[#71717a] ml-0.5">%</span>
        </div>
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
