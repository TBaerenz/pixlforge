import React, { useEffect, useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Grid3X3,
  Lock,
  Paintbrush,
  PenTool,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { BLEND_MODE_OPTIONS, type BlendMode } from '../../types';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';

export const LayersPanel: React.FC = () => {
  const [filterText, setFilterText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [opacityDraft, setOpacityDraft] = useState('100');
  const [fillDraft, setFillDraft] = useState('100');

  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const setActiveLayer = useDocumentStore((s) => s.setActiveLayer);
  const selectVectorObject = useDocumentStore((s) => s.selectVectorObject);
  const addRasterLayer = useDocumentStore((s) => s.addRasterLayer);
  const addVectorLayer = useDocumentStore((s) => s.addVectorLayer);
  const addGroupLayer = useDocumentStore((s) => s.addGroupLayer);
  const duplicateActiveLayer = useDocumentStore((s) => s.duplicateActiveLayer);
  const deleteActiveLayer = useDocumentStore((s) => s.deleteActiveLayer);
  const toggleLayerVisibility = useDocumentStore((s) => s.toggleLayerVisibility);
  const toggleLayerLock = useDocumentStore((s) => s.toggleLayerLock);
  const setLayerBlendMode = useDocumentStore((s) => s.setLayerBlendMode);
  const setLayerOpacity = useDocumentStore((s) => s.setLayerOpacity);
  const setLayerFillOpacity = useDocumentStore((s) => s.setLayerFillOpacity);
  const renameLayer = useDocumentStore((s) => s.renameLayer);
  const moveLayerOrder = useDocumentStore((s) => s.moveLayerOrder);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const openImportPixelMaskModal = useUIStore((s) => s.openImportPixelMaskModal);

  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;
  const activeLayerIdx = activeDoc && activeLayer
    ? activeDoc.layers.findIndex((l) => l.id === activeLayer.id)
    : -1;

  useEffect(() => {
    setOpacityDraft(String(Math.round((activeLayer?.opacity ?? 1) * 100)));
  }, [activeLayer?.id, activeLayer?.opacity]);

  useEffect(() => {
    setFillDraft(String(Math.round((activeLayer?.fillOpacity ?? 1) * 100)));
  }, [activeLayer?.id, activeLayer?.fillOpacity]);

  if (!activeDoc) return null;

  const displayLayers = [...activeDoc.layers]
    .reverse()
    .filter((l) => !filterText.trim() || l.name.toLowerCase().includes(filterText.trim().toLowerCase()));

  const commitRename = (layerId: string) => {
    if (draftName.trim()) {
      renameLayer(layerId, draftName);
    }
    setEditingId(null);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Blend Mode + Opacity + Fill Controls */}
      <div className="p-2.5 border-b border-[#34343c] space-y-2.5 bg-[#212126]">
        <div className="flex items-center gap-2">
          <select
            aria-label="Mischmodus"
            disabled={!activeLayer}
            value={activeLayer?.blendMode ?? 'normal'}
            onChange={(e) => activeLayer && setLayerBlendMode(activeLayer.id, e.target.value as BlendMode)}
            className="flex-1 bg-[#2a2a30] border border-[#3a3a44] rounded-sm px-2 py-1 text-[11px] text-[#ececef] outline-none focus:border-[#3b82f6] cursor-pointer"
          >
            {BLEND_MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!activeLayer}
            onClick={() => activeLayer && toggleLayerLock(activeLayer.id, 'all')}
            title="Ebene sperren"
            className={`p-1.5 rounded-sm border transition-colors cursor-pointer ${
              activeLayer?.locked.all
                ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                : 'bg-[#2a2a30] border-[#3a3a44] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
              <span>Deckkraft</span>
              <div className="flex items-center bg-[#141416] border border-[#34343c] rounded-sm px-1">
                <input
                  type="number"
                  aria-label="Ebenen-Deckkraft Prozent"
                  disabled={!activeLayer}
                  min={0}
                  max={100}
                  value={opacityDraft}
                  onChange={(e) => {
                    setOpacityDraft(e.target.value);
                    if (!activeLayer || e.target.value === '') return;
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isNaN(parsed)) {
                      setLayerOpacity(activeLayer.id, Math.max(0, Math.min(100, parsed)) / 100);
                    }
                  }}
                  onBlur={() => {
                    if (!activeLayer) return;
                    const parsed = parseFloat(opacityDraft);
                    const next = Number.isNaN(parsed)
                      ? Math.round(activeLayer.opacity * 100)
                      : Math.max(0, Math.min(100, Math.round(parsed)));
                    setLayerOpacity(activeLayer.id, next / 100);
                    setOpacityDraft(String(next));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  className="w-8 bg-transparent font-mono-tabular text-[#e4e4e7] text-right outline-none"
                />
                <span className="text-[#71717a] ml-0.5">%</span>
              </div>
            </div>
            <Slider.Root
              disabled={!activeLayer}
              value={[Math.round((activeLayer?.opacity ?? 1) * 100)]}
              min={0}
              max={100}
              step={1}
              onValueChange={(vals) => {
                const v = vals[0];
                if (activeLayer && v !== undefined) setLayerOpacity(activeLayer.id, v / 100);
              }}
              className="relative flex items-center select-none touch-none w-full h-3.5 cursor-pointer"
            >
              <Slider.Track className="bg-[#34343c] relative grow rounded-full h-[3px]">
                <Slider.Range className="absolute bg-[#3b82f6] rounded-full h-full" />
              </Slider.Track>
              <Slider.Thumb className="block w-2.5 h-2.5 bg-[#ececef] rounded-full focus:outline-none" />
            </Slider.Root>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
              <span>Fläche</span>
              <div className="flex items-center bg-[#141416] border border-[#34343c] rounded-sm px-1">
                <input
                  type="number"
                  aria-label="Ebenen-Fläche Prozent"
                  disabled={!activeLayer}
                  min={0}
                  max={100}
                  value={fillDraft}
                  onChange={(e) => {
                    setFillDraft(e.target.value);
                    if (!activeLayer || e.target.value === '') return;
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isNaN(parsed)) {
                      setLayerFillOpacity(activeLayer.id, Math.max(0, Math.min(100, parsed)) / 100);
                    }
                  }}
                  onBlur={() => {
                    if (!activeLayer) return;
                    const parsed = parseFloat(fillDraft);
                    const next = Number.isNaN(parsed)
                      ? Math.round(activeLayer.fillOpacity * 100)
                      : Math.max(0, Math.min(100, Math.round(parsed)));
                    setLayerFillOpacity(activeLayer.id, next / 100);
                    setFillDraft(String(next));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  className="w-8 bg-transparent font-mono-tabular text-[#e4e4e7] text-right outline-none"
                />
                <span className="text-[#71717a] ml-0.5">%</span>
              </div>
            </div>
            <Slider.Root
              disabled={!activeLayer}
              value={[Math.round((activeLayer?.fillOpacity ?? 1) * 100)]}
              min={0}
              max={100}
              step={1}
              onValueChange={(vals) => {
                const v = vals[0];
                if (activeLayer && v !== undefined) setLayerFillOpacity(activeLayer.id, v / 100);
              }}
              className="relative flex items-center select-none touch-none w-full h-3.5 cursor-pointer"
            >
              <Slider.Track className="bg-[#34343c] relative grow rounded-full h-[3px]">
                <Slider.Range className="absolute bg-[#3b82f6] rounded-full h-full" />
              </Slider.Track>
              <Slider.Thumb className="block w-2.5 h-2.5 bg-[#ececef] rounded-full focus:outline-none" />
            </Slider.Root>
          </div>
        </div>

        {/* Layer Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#71717a] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Ebenen filtern..."
            className="w-full bg-[#1b1b1f] border border-[#34343c] rounded-sm pl-7 pr-2 py-1 text-[11px] text-[#e4e4e7] placeholder:text-[#71717a] outline-none focus:border-[#3b82f6]"
          />
        </div>
      </div>

      {/* Layer Stack */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#2a2a30]">
        {displayLayers.map((layer) => {
          const isSelected = layer.id === activeDoc.activeLayerId;
          const isVector = layer.type === 'vector' || layer.type === 'shape' || layer.type === 'text';
          const vecObjects = layer.vectorObjects ?? [];

          return (
            <div key={layer.id}>
              <div
                onClick={() => setActiveLayer(layer.id)}
                onDoubleClick={() => {
                  setEditingId(layer.id);
                  setDraftName(layer.name);
                }}
                className={`flex items-center gap-2 px-2 py-1.5 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#3b82f6]/20 text-white'
                    : 'hover:bg-[#2a2a30] text-[#d4d4d8]'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleLayerVisibility(layer.id);
                  }}
                  aria-label={layer.visible ? 'Ebene ausblenden' : 'Ebene einblenden'}
                  className="p-1 text-[#a1a1aa] hover:text-white cursor-pointer shrink-0"
                >
                  {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-45" />}
                </button>

                <div className="w-8 h-8 rounded-[2px] border border-[#464652] pf-checkerboard-sm overflow-hidden flex items-center justify-center shrink-0">
                  {layer.thumbnailDataUrl ? (
                    <img
                      src={layer.thumbnailDataUrl}
                      alt={layer.name}
                      className={`w-full h-full object-contain ${
                        layer.type === 'pixel-mask' ? 'pf-pixelated' : ''
                      }`}
                    />
                  ) : (
                    <span className="text-[9px] font-mono-tabular text-[#71717a]">
                      {layer.type === 'group'
                        ? 'GRP'
                        : layer.type === 'pixel-mask'
                        ? 'MSK'
                        : isVector
                        ? 'VEC'
                        : 'PX'}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  {editingId === layer.id ? (
                    <input
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={() => commitRename(layer.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(layer.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full bg-[#141416] border border-[#3b82f6] rounded-sm px-1.5 py-0.5 text-[11px] text-white outline-none"
                    />
                  ) : (
                    <>
                      <div className="text-[11px] font-medium truncate flex items-center gap-1.5">
                        {layer.type === 'pixel-mask' ? (
                          <Grid3X3 className="w-3 h-3 text-[#22d3ee] shrink-0" />
                        ) : isVector ? (
                          <PenTool className="w-3 h-3 text-[#60a5fa] shrink-0" />
                        ) : layer.type === 'raster' ? (
                          <Paintbrush className="w-3 h-3 text-[#a1a1aa] shrink-0" />
                        ) : null}
                        <span className="truncate">{layer.name}</span>
                      </div>
                      <div className="text-[10px] text-[#71717a] flex items-center gap-1.5 font-mono-tabular">
                        <span>
                          {layer.type === 'pixel-mask'
                            ? `Pixelmaske (${layer.pixelMask?.gridWidth ?? 0}×${layer.pixelMask?.gridHeight ?? 0})`
                            : isVector
                            ? `Vektor (${vecObjects.length})`
                            : layer.type === 'group'
                            ? 'Gruppe'
                            : 'Malebene'}
                        </span>
                        <span>·</span>
                        <span>{layer.blendMode}</span>
                        <span>·</span>
                        <span>{Math.round(layer.opacity * 100)}%</span>
                      </div>
                    </>
                  )}
                </div>

                {layer.locked.all && <Lock className="w-3 h-3 text-[#71717a] shrink-0" />}
              </div>

              {/* Clickable Vector Objects inside Vector Layer */}
              {isVector && vecObjects.length > 0 && (
                <div className="bg-[#19191d] pl-10 pr-2 py-1 space-y-0.5 border-t border-[#26262c]">
                  {[...vecObjects].reverse().map((obj) => {
                    const isObjSelected = activeDoc.selectedVectorObjectId === obj.id;
                    return (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => selectVectorObject(layer.id, obj.id)}
                        className={`w-full text-left px-2 py-0.5 rounded-sm text-[10px] flex items-center justify-between cursor-pointer transition-colors ${
                          isObjSelected
                            ? 'bg-[#3b82f6]/25 text-white font-medium'
                            : 'text-[#a1a1aa] hover:text-white hover:bg-[#27272c]'
                        }`}
                      >
                        <span className="truncate">{obj.name}</span>
                        <span className="font-mono-tabular text-[9px] text-[#71717a]">{obj.kind}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Layer Actions: Raster (Malebene) & Vector (Vektorebene) */}
      <div className="h-8 bg-[#1b1b1f] border-t border-[#34343c] px-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!activeLayer || activeLayerIdx >= activeDoc.layers.length - 1}
            onClick={() => activeLayer && moveLayerOrder(activeLayer.id, 'up')}
            title="Ebene nach oben"
            aria-label="Ebene nach oben"
            className="p-1 text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] rounded-sm disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!activeLayer || activeLayerIdx <= 0}
            onClick={() => activeLayer && moveLayerOrder(activeLayer.id, 'down')}
            title="Ebene nach unten"
            aria-label="Ebene nach unten"
            className="p-1 text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] rounded-sm disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => addGroupLayer()}
            title="Neue Gruppe"
            aria-label="Neue Gruppe"
            className="p-1 text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] rounded-sm cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!activeLayer}
            onClick={() => duplicateActiveLayer()}
            title="Aktive Ebene duplizieren"
            aria-label="Aktive Ebene duplizieren"
            className="p-1 text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] rounded-sm disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('create-pixel-mask')}
            title="Neue Pixelmaske"
            className="p-1 text-[#22d3ee] hover:text-white hover:bg-[#2a2a30] rounded-sm cursor-pointer"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              openImportPixelMaskModal(activeLayer?.type === 'pixel-mask' ? activeLayer.id : null)
            }
            title="Pixeldatei / Bild in Pixelmaske importieren"
            className="p-1 text-[#22d3ee] hover:text-white hover:bg-[#2a2a30] rounded-sm cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              addVectorLayer();
            }}
            title="Neue Vektorebene"
            className="p-1 text-[#60a5fa] hover:text-white hover:bg-[#2a2a30] rounded-sm cursor-pointer"
          >
            <PenTool className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              addRasterLayer();
            }}
            title="Neue Malebene (Raster)"
            className="p-1 text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] rounded-sm cursor-pointer"
          >
            <Paintbrush className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('add-layer')}
            title="Neue Ebene einfügen..."
            aria-label="Neue Ebene einfügen"
            className="p-1 bg-[#3b82f6] hover:bg-[#2563eb] text-white rounded-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!activeLayer || activeDoc.layers.length <= 1}
            onClick={() => deleteActiveLayer()}
            title="Ebene löschen"
            aria-label="Ebene löschen"
            className="p-1 text-[#a1a1aa] hover:text-[#f87171] hover:bg-[#2a2a30] rounded-sm disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
