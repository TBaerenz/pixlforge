import React, { useRef } from 'react';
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
  return (
    <div className="flex items-center gap-2 shrink-0">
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
      <span className="text-[11px] font-mono-tabular text-[#e4e4e7] w-10 text-right whitespace-nowrap">
        {value}{unit}
      </span>
    </div>
  );
}

export const OptionsBar: React.FC = () => {
  const fontInputRef = useRef<HTMLInputElement>(null);

  const activeTool = useToolStore((s) => s.activeTool);
  const brush = useToolStore((s) => s.brush);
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

  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const clearSelection = useDocumentStore((s) => s.clearSelection);
  const zoom = useUIStore((s) => s.viewport.zoom);
  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const resetZoom100 = useUIStore((s) => s.resetZoom100);
  const zoomByFactor = useUIStore((s) => s.zoomByFactor);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);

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

        {isBrushLike && (
          <div className="flex items-center gap-4">
            <CompactSlider
              label="Größe"
              value={brush.size}
              min={1}
              max={250}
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
          <div className="flex items-center gap-4">
            <CompactSlider
              label="Toleranz"
              value={tolerance}
              min={0}
              max={200}
              onChange={setTolerance}
            />
            {activeDoc?.selection && (
              <button
                type="button"
                onClick={clearSelection}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
              >
                Auswahl aufheben (Strg+D)
              </button>
            )}
          </div>
        )}

        {(activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse' || activeTool === 'lasso') && (
          <div className="flex items-center gap-3 text-[11px] text-[#a1a1aa]">
            <span>Ziehen zum Auswählen</span>
            {activeDoc?.selection && (
              <button
                type="button"
                onClick={clearSelection}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
              >
                Aufheben (Strg+D)
              </button>
            )}
          </div>
        )}

        {activeTool === 'gradient' && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#a1a1aa]">Verlauf:</span>
            {(['linear', 'radial'] as GradientKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setGradientKind(k)}
                className={`px-2 py-0.5 text-[11px] rounded-sm border capitalize cursor-pointer ${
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

        {activeTool === 'shape-rect' && (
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
              max={24}
              unit="px"
              widthClass="w-16"
              onChange={setShapeStrokeWidth}
            />
            {shapeKind === 'rect' && (
              <CompactSlider
                label="Radius"
                value={shapeCornerRadius}
                min={0}
                max={100}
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
              min={12}
              max={200}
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
            Rahmen auf Canvas aufziehen → Loslassen zum Freistellen
          </span>
        )}

        {activeTool === 'eyedropper' && (
          <span className="text-[11px] text-[#a1a1aa] whitespace-nowrap">
            Klick = Vordergrundfarbe · Alt+Klick = Hintergrundfarbe
          </span>
        )}

        {(activeTool === 'zoom' || activeTool === 'hand') && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => zoomByFactor(1.25)}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              + Rein
            </button>
            <button
              type="button"
              onClick={() => zoomByFactor(0.8)}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              − Raus
            </button>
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
      </div>

      <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#a1a1aa] font-mono-tabular">
        <span>{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          onClick={() => activeDoc && fitToScreen(activeDoc.width, activeDoc.height)}
          className="px-2 py-0.5 bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#d4d4d8] hover:text-white font-sans cursor-pointer whitespace-nowrap"
        >
          Einpassen
        </button>
      </div>
    </div>
  );
};
