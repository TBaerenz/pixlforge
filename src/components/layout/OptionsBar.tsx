import React, { useEffect, useRef, useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import { Upload } from 'lucide-react';
import { TOOL_BY_ID } from '../../core/tools/toolRegistry';
import { registerLocalFontFile } from '../../core/io/pxfFormat';
import { useToolStore } from '../../store/toolStore';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';
import type { GradientKind, VectorShapeKind } from '../../types';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  widthClass?: string;
  onChange: (val: number) => void;
}

function CompactSlider({
  label,
  value,
  min,
  max,
  unit = '',
  widthClass = 'w-20',
  onChange,
}: SliderControlProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = parseFloat(draft);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(min, Math.min(max, Math.round(parsed)));
      onChange(clamped);
      setDraft(String(clamped));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <span className="text-[11px] text-[#a1a1aa] whitespace-nowrap">{label}</span>
      <Slider.Root
        className={`relative flex items-center select-none touch-none ${widthClass} h-4 cursor-pointer`}
        value={[value]}
        min={min}
        max={max}
        step={1}
        onValueChange={(vals) => {
          const v = vals[0];
          if (v !== undefined) onChange(v);
        }}
      >
        <Slider.Track className="bg-[#34343c] relative grow rounded-full h-[3px]">
          <Slider.Range className="absolute bg-[#3b82f6] rounded-full h-full" />
        </Slider.Track>
        <Slider.Thumb className="block w-2.5 h-2.5 bg-[#e4e4e7] border border-[#141416] rounded-full hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]" />
      </Slider.Root>
      <div className="flex items-center bg-[#141416] border border-[#34343c] rounded-sm px-1 py-0.5">
        <input
          type="number"
          min={min}
          max={max}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit();
              e.currentTarget.blur();
            }
          }}
          className="w-10 bg-transparent text-[11px] font-mono-tabular text-[#e4e4e7] text-right outline-none"
        />
        {unit && <span className="text-[10px] text-[#71717a] ml-0.5">{unit}</span>}
      </div>
    </div>
  );
}

export const OptionsBar: React.FC = () => {
  const fontInputRef = useRef<HTMLInputElement>(null);

  const activeTool = useToolStore((s) => s.activeTool);
  const brush = useToolStore((s) => s.brush);
  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const updateBrush = useToolStore((s) => s.updateBrush);
  const moveAutoSelect = useToolStore((s) => s.moveAutoSelect);
  const setMoveAutoSelect = useToolStore((s) => s.setMoveAutoSelect);
  const moveShowTransformControls = useToolStore((s) => s.moveShowTransformControls);
  const setMoveShowTransformControls = useToolStore((s) => s.setMoveShowTransformControls);
  const tolerance = useToolStore((s) => s.tolerance);
  const setTolerance = useToolStore((s) => s.setTolerance);
  const shapeKind = useToolStore((s) => s.shapeKind);
  const setShapeKind = useToolStore((s) => s.setShapeKind);
  const shapeStrokeWidth = useToolStore((s) => s.shapeStrokeWidth);
  const setShapeStrokeWidth = useToolStore((s) => s.setShapeStrokeWidth);
  const shapeCornerRadius = useToolStore((s) => s.shapeCornerRadius);
  const setShapeCornerRadius = useToolStore((s) => s.setShapeCornerRadius);
  const gradientKind = useToolStore((s) => s.gradientKind);
  const setGradientKind = useToolStore((s) => s.setGradientKind);
  const textFontFamily = useToolStore((s) => s.textFontFamily);
  const setTextFontFamily = useToolStore((s) => s.setTextFontFamily);
  const textFontSize = useToolStore((s) => s.textFontSize);
  const setTextFontSize = useToolStore((s) => s.setTextFontSize);
  const availableFonts = useToolStore((s) => s.availableFonts);
  const addAvailableFont = useToolStore((s) => s.addAvailableFont);
  const cloneSource = useToolStore((s) => s.cloneSource);
  const pixelMaskBrushSize = useToolStore((s) => s.pixelMaskBrushSize);
  const setPixelMaskBrushSize = useToolStore((s) => s.setPixelMaskBrushSize);
  const pixelMaskErase = useToolStore((s) => s.pixelMaskErase);
  const setPixelMaskErase = useToolStore((s) => s.setPixelMaskErase);
  const pixelMaskShapeFilled = useToolStore((s) => s.pixelMaskShapeFilled);
  const setPixelMaskShapeFilled = useToolStore((s) => s.setPixelMaskShapeFilled);

  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const clearSelection = useDocumentStore((s) => s.clearSelection);
  const invertSelection = useDocumentStore((s) => s.invertSelection);
  const fillSelection = useDocumentStore((s) => s.fillSelection);
  const copySelectionToNewLayer = useDocumentStore((s) => s.copySelectionToNewLayer);
  const deleteSelectionPixels = useDocumentStore((s) => s.deleteSelectionPixels);
  const cropDocument = useDocumentStore((s) => s.cropDocument);
  const togglePixelMaskGrid = useDocumentStore((s) => s.togglePixelMaskGrid);

  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const resetZoom100 = useUIStore((s) => s.resetZoom100);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);
  const openResizePixelMaskModal = useUIStore((s) => s.openResizePixelMaskModal);

  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;
  const isPixelMask = activeLayer?.type === 'pixel-mask' && Boolean(activeLayer.pixelMask);

  const def = TOOL_BY_ID[activeTool];

  const isBrushLike =
    activeTool === 'brush' ||
    activeTool === 'eraser' ||
    activeTool === 'healing' ||
    activeTool === 'clone-stamp' ||
    activeTool === 'smudge' ||
    activeTool === 'dodge';

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const family = await registerLocalFontFile(file);
      addAvailableFont(family);
      setStatusNotification(`Lokale Schriftart geladen: ${family}`);
    } catch {
      setStatusNotification('Schriftdatei konnte nicht geladen werden.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-9 bg-[#212126] border-b border-[#34343c] px-3 flex items-center justify-between gap-4 overflow-x-auto shrink-0 select-none">
      <input
        ref={fontInputRef}
        type="file"
        accept=".ttf,.otf,.woff2,.woff"
        onChange={handleFontUpload}
        className="hidden"
      />

      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-1.5 pr-3 border-r border-[#34343c] shrink-0">
          <span className="text-[12px] font-medium text-[#ececef] whitespace-nowrap">
            {def.label}
          </span>
          <span className="text-[11px] font-mono-tabular text-[#71717a] whitespace-nowrap">
            ({def.shortcut})
          </span>
        </div>

        {isPixelMask && activeLayer?.pixelMask && (
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono-tabular text-[#22d3ee] whitespace-nowrap">
              {activeLayer.pixelMask.gridWidth} × {activeLayer.pixelMask.gridHeight} px
            </span>
            {activeTool === 'brush' ? (
              <CompactSlider
                label="Pixel-Größe"
                value={pixelMaskBrushSize}
                min={1}
                max={64}
                unit="px"
                widthClass="w-20"
                onChange={setPixelMaskBrushSize}
              />
            ) : (
              <>
                <select
                  aria-label="Formtyp"
                  value={shapeKind}
                  onChange={(e) => setShapeKind(e.target.value as VectorShapeKind)}
                  className="bg-[#2a2a30] border border-[#3a3a44] rounded-sm px-2 py-0.5 text-[11px] text-[#ececef] outline-none cursor-pointer"
                >
                  <option value="rect">Rechteck</option>
                  <option value="ellipse">Ellipse</option>
                  <option value="polygon">Polygon</option>
                </select>
                <button
                  type="button"
                  onClick={() => setPixelMaskShapeFilled(!pixelMaskShapeFilled)}
                  className={`px-2 py-0.5 text-[11px] rounded-sm border cursor-pointer whitespace-nowrap ${
                    pixelMaskShapeFilled
                      ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                      : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
                  }`}
                >
                  {pixelMaskShapeFilled ? 'Gefüllt' : 'Kontur'}
                </button>
                {!pixelMaskShapeFilled && (
                  <CompactSlider
                    label="Dicke"
                    value={Math.max(1, shapeStrokeWidth)}
                    min={1}
                    max={32}
                    unit="px"
                    widthClass="w-16"
                    onChange={setShapeStrokeWidth}
                  />
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setPixelMaskErase(!pixelMaskErase)}
              className={`px-2 py-0.5 text-[11px] rounded-sm border cursor-pointer whitespace-nowrap ${
                pixelMaskErase
                  ? 'bg-[#7f1d1d]/40 border-[#ef4444] text-[#fca5a5]'
                  : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa] hover:text-white'
              }`}
            >
              {pixelMaskErase ? 'Radieren: AN' : 'Radieren'}
            </button>
            <button
              type="button"
              onClick={() => togglePixelMaskGrid(activeLayer.id)}
              className={`px-2 py-0.5 text-[11px] rounded-sm border cursor-pointer whitespace-nowrap ${
                activeLayer.pixelMask.showGrid
                  ? 'bg-[#22d3ee]/15 border-[#22d3ee]/60 text-[#67e8f9]'
                  : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
              }`}
            >
              Raster
            </button>
            <button
              type="button"
              onClick={() =>
                openResizePixelMaskModal(
                  activeLayer.id,
                  activeLayer.pixelMask!.gridWidth,
                  activeLayer.pixelMask!.gridHeight
                )
              }
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#3b82f6] border border-[#3a3a44] rounded-sm text-[#e4e4e7] hover:text-white cursor-pointer whitespace-nowrap"
            >
              Größe ändern...
            </button>
          </div>
        )}

        {!isPixelMask && isBrushLike && (
          <div className="flex items-center gap-3">
            <CompactSlider
              label="Größe"
              value={brush.size}
              min={1}
              max={500}
              unit="px"
              onChange={(size) => updateBrush({ size })}
            />
            <CompactSlider
              label="Härte"
              value={brush.hardness}
              min={0}
              max={100}
              unit="%"
              onChange={(hardness) => updateBrush({ hardness })}
            />
            <CompactSlider
              label="Deckkraft"
              value={brush.opacity}
              min={1}
              max={100}
              unit="%"
              onChange={(opacity) => updateBrush({ opacity })}
            />
            <CompactSlider
              label="Glättung"
              value={brush.smoothing}
              min={0}
              max={100}
              unit="%"
              onChange={(smoothing) => updateBrush({ smoothing })}
            />
            <button
              type="button"
              onClick={() => updateBrush({ pressureSize: !brush.pressureSize })}
              className={`px-2 py-0.5 text-[11px] rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                brush.pressureSize
                  ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                  : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa] hover:text-white'
              }`}
            >
              Stiftdruck
            </button>
            {activeTool === 'clone-stamp' && (
              <span className="text-[11px] text-[#a1a1aa] whitespace-nowrap font-mono-tabular">
                {cloneSource ? `Quelle: ${cloneSource.x}, ${cloneSource.y}` : 'Alt+Klick = Quelle'}
              </span>
            )}
          </div>
        )}

        {activeTool === 'move' && (
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px] text-[#d4d4d8] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={moveAutoSelect}
                onChange={(e) => setMoveAutoSelect(e.target.checked)}
                className="accent-[#3b82f6]"
              />
              Auto-Auswahl (Vektor & Ebene)
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-[#d4d4d8] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={moveShowTransformControls}
                onChange={(e) => setMoveShowTransformControls(e.target.checked)}
                className="accent-[#3b82f6]"
              />
              Objektrahmen
            </label>
          </div>
        )}

        {(activeTool === 'magic-wand' || activeTool === 'fill') && (
          <CompactSlider
            label="Toleranz"
            value={tolerance}
            min={0}
            max={255}
            onChange={setTolerance}
          />
        )}

        {activeTool === 'gradient' && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#a1a1aa]">Verlauf:</span>
            {(['linear', 'radial'] as GradientKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setGradientKind(k)}
                className={`px-2 py-0.5 text-[11px] rounded-sm border cursor-pointer ${
                  gradientKind === k
                    ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-white'
                    : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
                }`}
              >
                {k === 'linear' ? 'Linear' : 'Radial'}
              </button>
            ))}
          </div>
        )}

        {!isPixelMask && activeTool === 'shape-rect' && (
          <div className="flex items-center gap-3">
            <select
              aria-label="Formtyp"
              value={shapeKind}
              onChange={(e) => setShapeKind(e.target.value as VectorShapeKind)}
              className="bg-[#2a2a30] border border-[#3a3a44] rounded-sm px-2 py-0.5 text-[11px] text-[#ececef] outline-none cursor-pointer"
            >
              <option value="rect">Rechteck</option>
              <option value="ellipse">Ellipse</option>
              <option value="polygon">Polygon</option>
            </select>
            <CompactSlider
              label="Kontur"
              value={shapeStrokeWidth}
              min={0}
              max={64}
              unit="px"
              widthClass="w-16"
              onChange={setShapeStrokeWidth}
            />
            {shapeKind === 'rect' && (
              <CompactSlider
                label="Radius"
                value={shapeCornerRadius}
                min={0}
                max={200}
                unit="px"
                widthClass="w-16"
                onChange={setShapeCornerRadius}
              />
            )}
          </div>
        )}

        {activeTool === 'pen' && (
          <span className="text-[11px] text-[#a1a1aa] whitespace-nowrap">
            Klick = Ankerpunkt · Doppelklick/Enter = Pfad abschließen · Esc = Abbrechen
          </span>
        )}

        {activeTool === 'text' && (
          <div className="flex items-center gap-3">
            <select
              aria-label="Schriftart"
              value={textFontFamily}
              onChange={(e) => setTextFontFamily(e.target.value)}
              className="bg-[#2a2a30] border border-[#3a3a44] rounded-sm px-2 py-0.5 text-[11px] text-[#ececef] outline-none cursor-pointer"
            >
              {availableFonts.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <CompactSlider
              label="Größe"
              value={textFontSize}
              min={8}
              max={400}
              unit="px"
              widthClass="w-20"
              onChange={setTextFontSize}
            />
            <button
              type="button"
              onClick={() => fontInputRef.current?.click()}
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3 h-3" />
              Font laden (.ttf/.woff2)
            </button>
          </div>
        )}

        {activeTool === 'crop' && (
          <span className="text-[11px] text-[#a1a1aa] whitespace-nowrap">
            Rahmen auf Canvas aufziehen → Loslassen zum Freistellen (Strg+Z macht rückgängig)
          </span>
        )}

        {activeTool === 'eyedropper' && (
          <span className="text-[11px] text-[#a1a1aa] whitespace-nowrap">
            Klick = Vordergrundfarbe · Alt+Klick = Hintergrundfarbe
          </span>
        )}

        {activeTool === 'hand' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetZoom100}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              100%
            </button>
            <button
              type="button"
              onClick={() => activeDoc && fitToScreen(activeDoc.width, activeDoc.height)}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              Anpassen
            </button>
          </div>
        )}

        {/* Active Selection Contextual Actions */}
        {activeDoc?.selection && (
          <div className="flex items-center gap-1.5 pl-3 border-l border-[#34343c] shrink-0">
            <span className="text-[11px] text-[#93c5fd] font-medium whitespace-nowrap">
              Auswahl:
            </span>
            <button
              type="button"
              onClick={() => fillSelection(foregroundColor)}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              Füllen
            </button>
            <button
              type="button"
              onClick={copySelectionToNewLayer}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              Auf neue Ebene
            </button>
            <button
              type="button"
              onClick={invertSelection}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              Umkehren
            </button>
            <button
              type="button"
              onClick={() => {
                const s = activeDoc.selection;
                if (s && s.width >= 4 && s.height >= 4) {
                  cropDocument(s.x, s.y, s.width, s.height);
                  setTimeout(() => fitToScreen(s.width, s.height), 25);
                }
              }}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              Zuschneiden
            </button>
            <button
              type="button"
              onClick={deleteSelectionPixels}
              className="px-2 py-0.5 text-[11px] bg-[#7f1d1d]/30 hover:bg-[#991b1b]/50 border border-[#ef4444]/40 rounded-sm text-[#fca5a5] whitespace-nowrap cursor-pointer"
            >
              Löschen
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#a1a1aa] hover:text-white whitespace-nowrap cursor-pointer"
            >
              Aufheben
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
