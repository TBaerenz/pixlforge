import React, { useEffect, useState } from 'react';
import { Grid3X3, Trash2, Upload } from 'lucide-react';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';

interface DraftNumberInputProps {
  value: number;
  min?: number;
  max?: number;
  onCommit: (next: number) => void;
  className?: string;
}

const DraftNumberInput: React.FC<DraftNumberInputProps> = ({
  value,
  min,
  max,
  onCommit,
  className,
}) => {
  const [draft, setDraft] = useState(String(Math.round(value)));

  useEffect(() => {
    setDraft(String(Math.round(value)));
  }, [value]);

  const commit = () => {
    const parsed = parseFloat(draft);
    if (Number.isNaN(parsed)) {
      setDraft(String(Math.round(value)));
      return;
    }
    let next = Math.round(parsed);
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    setDraft(String(next));
    if (next !== Math.round(value)) {
      onCommit(next);
    }
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      className={className}
    />
  );
};

export const PropertiesPanel: React.FC = () => {
  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const updateVectorObjectLive = useDocumentStore((s) => s.updateVectorObjectLive);
  const commitVectorObjectsChange = useDocumentStore((s) => s.commitVectorObjectsChange);
  const deleteSelectedVectorObject = useDocumentStore((s) => s.deleteSelectedVectorObject);
  const togglePixelMaskGrid = useDocumentStore((s) => s.togglePixelMaskGrid);
  const openResizePixelMaskModal = useUIStore((s) => s.openResizePixelMaskModal);
  const openImportPixelMaskModal = useUIStore((s) => s.openImportPixelMaskModal);

  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId);
  const selectedObj =
    activeLayer?.vectorObjects?.find((o) => o.id === activeDoc?.selectedVectorObjectId) ?? null;

  const pmW = activeLayer?.pixelMask?.gridWidth ?? 100;
  const pmH = activeLayer?.pixelMask?.gridHeight ?? 100;
  const [draftPmW, setDraftPmW] = useState(String(pmW));
  const [draftPmH, setDraftPmH] = useState(String(pmH));

  useEffect(() => {
    setDraftPmW(String(pmW));
    setDraftPmH(String(pmH));
  }, [activeLayer?.id, pmW, pmH]);

  if (!activeDoc) return null;

  const commitPropChange = (label: string, patch: Record<string, unknown>) => {
    if (!activeLayer || !selectedObj) return;
    const beforeObjs = structuredClone(activeLayer.vectorObjects ?? []);
    updateVectorObjectLive(activeLayer.id, selectedObj.id, patch);
    commitVectorObjectsChange(activeLayer.id, label, beforeObjs, selectedObj.id);
  };

  return (
    <div className="p-3 space-y-4 overflow-y-auto h-full text-[11px]">
      {activeLayer && selectedObj && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between pb-1 border-b border-[#34343c]">
            <h3 className="text-[11px] font-semibold text-[#93c5fd]">
              Vektorobjekt: {selectedObj.name}
            </h3>
            <button
              type="button"
              onClick={deleteSelectedVectorObject}
              title="Vektorobjekt löschen (Entf)"
              className="p-1 text-[#a1a1aa] hover:text-[#f87171] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">X (px)</span>
              <DraftNumberInput
                value={selectedObj.x}
                onCommit={(next) => commitPropChange('Vektor X', { x: next })}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Y (px)</span>
              <DraftNumberInput
                value={selectedObj.y}
                onCommit={(next) => commitPropChange('Vektor Y', { y: next })}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Breite (px)</span>
              <DraftNumberInput
                min={4}
                value={selectedObj.width}
                onCommit={(next) => commitPropChange('Vektor Breite', { width: next })}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Höhe (px)</span>
              <DraftNumberInput
                min={4}
                value={selectedObj.height}
                onCommit={(next) => commitPropChange('Vektor Höhe', { height: next })}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Füllung</span>
              <input
                type="color"
                value={selectedObj.fill ?? '#3B82F6'}
                onChange={(e) => commitPropChange('Füllfarbe', { fill: e.target.value })}
                className="w-full h-7 bg-[#141416] border border-[#34343c] rounded-sm cursor-pointer"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Kontur</span>
              <input
                type="color"
                value={selectedObj.stroke ?? '#FFFFFF'}
                onChange={(e) =>
                  commitPropChange('Konturfarbe', {
                    stroke: e.target.value,
                    strokeWidth: selectedObj.strokeWidth > 0 ? selectedObj.strokeWidth : 1,
                  })
                }
                className="w-full h-7 bg-[#141416] border border-[#34343c] rounded-sm cursor-pointer"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Konturstärke (px)</span>
              <DraftNumberInput
                min={0}
                max={64}
                value={selectedObj.strokeWidth}
                onCommit={(next) => commitPropChange('Konturstärke', { strokeWidth: next })}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>
            {selectedObj.kind === 'rect' && (
              <label className="space-y-0.5">
                <span className="text-[10px] text-[#a1a1aa]">Eckenradius (px)</span>
                <DraftNumberInput
                  min={0}
                  max={200}
                  value={selectedObj.cornerRadius}
                  onCommit={(next) => commitPropChange('Eckenradius', { cornerRadius: next })}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
            )}
          </div>

          {selectedObj.kind === 'text' && (
            <label className="block space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Textinhalt</span>
              <input
                type="text"
                value={selectedObj.text ?? ''}
                onChange={(e) => commitPropChange('Text bearbeiten', { text: e.target.value })}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1 text-[#ececef]"
              />
            </label>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold text-[#ececef] pb-1 border-b border-[#34343c]">
          Dokument
        </h3>
        <div className="grid grid-cols-2 gap-y-1.5 text-[#a1a1aa]">
          <span>Name</span>
          <span className="text-[#ececef] text-right truncate">{activeDoc.name}</span>
          <span>Abmessungen</span>
          <span className="font-mono-tabular text-[#ececef] text-right">
            {activeDoc.width} × {activeDoc.height} px
          </span>
          <span>Auflösung</span>
          <span className="font-mono-tabular text-[#ececef] text-right">{activeDoc.dpi} DPI</span>
          <span>Farbmodus</span>
          <span className="text-[#ececef] text-right">
            RGB / {activeDoc.bitDepth}-Bit
          </span>
          <span>Farbprofil</span>
          <span className="text-[#ececef] text-right">{activeDoc.colorProfile}</span>
        </div>
      </section>

      {activeLayer?.type === 'pixel-mask' && activeLayer.pixelMask && (
        <section className="space-y-2.5 p-2.5 bg-[#1b1b1f] border border-[#34343c] rounded-sm">
          <div className="flex items-center justify-between pb-1 border-b border-[#34343c]">
            <h3 className="flex items-center gap-1.5 text-[11px] font-semibold text-[#22d3ee]">
              <Grid3X3 className="w-3.5 h-3.5" />
              Pixelmaske-Größe
            </h3>
            <label className="flex items-center gap-1 text-[10px] text-[#d4d4d8] cursor-pointer">
              <input
                type="checkbox"
                checked={activeLayer.pixelMask.showGrid}
                onChange={() => togglePixelMaskGrid(activeLayer.id)}
                className="accent-[#3b82f6]"
              />
              <span>Raster</span>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Pixel Breite</span>
              <input
                type="number"
                min={1}
                max={2048}
                value={draftPmW}
                onChange={(e) => setDraftPmW(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    openResizePixelMaskModal(
                      activeLayer.id,
                      Math.max(1, Math.min(2048, Math.round(parseFloat(draftPmW) || pmW))),
                      Math.max(1, Math.min(2048, Math.round(parseFloat(draftPmH) || pmH)))
                    );
                  }
                }}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[#a1a1aa]">Pixel Höhe</span>
              <input
                type="number"
                min={1}
                max={2048}
                value={draftPmH}
                onChange={(e) => setDraftPmH(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    openResizePixelMaskModal(
                      activeLayer.id,
                      Math.max(1, Math.min(2048, Math.round(parseFloat(draftPmW) || pmW))),
                      Math.max(1, Math.min(2048, Math.round(parseFloat(draftPmH) || pmH)))
                    );
                  }
                }}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 font-mono-tabular text-[#ececef]"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() =>
              openResizePixelMaskModal(
                activeLayer.id,
                Math.max(1, Math.min(2048, Math.round(parseFloat(draftPmW) || pmW))),
                Math.max(1, Math.min(2048, Math.round(parseFloat(draftPmH) || pmH)))
              )
            }
            className="w-full py-1.5 text-[11px] font-medium bg-[#3b82f6] hover:bg-[#2563eb] text-white rounded-sm cursor-pointer"
          >
            Größe mit Vorschau ändern...
          </button>
          <button
            type="button"
            onClick={() => openImportPixelMaskModal(activeLayer.id)}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium bg-[#0e7490]/25 hover:bg-[#0891b2] border border-[#22d3ee]/50 text-[#a5f3fc] hover:text-white rounded-sm cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Pixeldatei / Bild importieren...
          </button>
        </section>
      )}

      {activeLayer && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold text-[#ececef] pb-1 border-b border-[#34343c]">
            Aktive Ebene
          </h3>
          <div className="grid grid-cols-2 gap-y-1.5 text-[#a1a1aa]">
            <span>Bezeichnung</span>
            <span className="text-[#ececef] text-right truncate">{activeLayer.name}</span>
            <span>Ebenentyp</span>
            <span className="text-[#ececef] text-right">
              {activeLayer.type === 'pixel-mask'
                ? 'Pixelmaske'
                : activeLayer.type === 'vector'
                ? 'Vektorebene'
                : activeLayer.type === 'raster'
                ? 'Malebene'
                : activeLayer.type}
            </span>
            <span>Position X / Y</span>
            <span className="font-mono-tabular text-[#ececef] text-right">
              {Math.round(activeLayer.transform.x)} / {Math.round(activeLayer.transform.y)} px
            </span>
            <span>Mischmodus</span>
            <span className="text-[#ececef] text-right">{activeLayer.blendMode}</span>
          </div>
        </section>
      )}
    </div>
  );
};
