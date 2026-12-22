import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import {
  ArrowRight,
  ChevronsRight,
  Circle,
  Diamond,
  Heart,
  Hexagon,
  ImagePlus,
  MessageSquare,
  Minus,
  Pentagon,
  Plus,
  Sparkles,
  Square,
  Star,
  Triangle,
  Upload,
} from 'lucide-react';
import {
  TOOL_BY_ID,
  isFreeformPolygonTool,
  isShapeDragTool,
  shapeToolToKind,
} from '../../core/tools/toolRegistry';
import { SHAPE_LABELS, buildVectorShapeObject } from '../../core/engine/vectorRenderer';
import {
  TEXTURE_PRESETS,
  getTexturePreviewDataUrl,
  setCustomTextureFromDataUrl,
} from '../../core/engine/texturePatterns';
import { rgbaToHex } from '../../core/math/color';
import { registerLocalFontFile } from '../../core/io/pxfFormat';
import { useToolStore } from '../../store/toolStore';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';
import type { GradientKind, ToolId, VectorShapeKind } from '../../types';

const VECTOR_SHAPE_BUTTONS: Array<{
  toolId: ToolId;
  kind: VectorShapeKind;
  label: string;
  icon: React.ReactNode;
}> = [
  { toolId: 'shape-rect', kind: 'rect', label: 'Rechteck', icon: <Square className="w-3.5 h-3.5" /> },
  { toolId: 'shape-ellipse', kind: 'ellipse', label: 'Ellipse', icon: <Circle className="w-3.5 h-3.5" /> },
  { toolId: 'shape-triangle', kind: 'triangle', label: 'Dreieck', icon: <Triangle className="w-3.5 h-3.5" /> },
  { toolId: 'shape-diamond', kind: 'diamond', label: 'Raute', icon: <Diamond className="w-3.5 h-3.5" /> },
  { toolId: 'shape-pentagon', kind: 'pentagon', label: 'Fünfeck', icon: <Pentagon className="w-3.5 h-3.5" /> },
  { toolId: 'shape-hexagon', kind: 'hexagon', label: 'Sechseck', icon: <Hexagon className="w-3.5 h-3.5" /> },
  { toolId: 'shape-star', kind: 'star', label: 'Stern', icon: <Star className="w-3.5 h-3.5" /> },
  { toolId: 'shape-star-8', kind: 'star-8', label: '8-Zack-Stern', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { toolId: 'shape-arrow', kind: 'arrow', label: 'Pfeil', icon: <ArrowRight className="w-3.5 h-3.5" /> },
  { toolId: 'shape-heart', kind: 'heart', label: 'Herz', icon: <Heart className="w-3.5 h-3.5" /> },
  { toolId: 'shape-cross', kind: 'cross', label: 'Kreuz', icon: <Plus className="w-3.5 h-3.5" /> },
  { toolId: 'shape-speech-bubble', kind: 'speech-bubble', label: 'Sprechblase', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { toolId: 'shape-chevron', kind: 'chevron', label: 'Winkel', icon: <ChevronsRight className="w-3.5 h-3.5" /> },
  { toolId: 'shape-line', kind: 'line', label: 'Linie', icon: <Minus className="w-3.5 h-3.5 -rotate-45" /> },
];

const PIXEL_MASK_SHAPE_OPTIONS: VectorShapeKind[] = [
  'rect',
  'ellipse',
  'triangle',
  'diamond',
  'pentagon',
  'hexagon',
  'star',
  'star-8',
  'arrow',
  'heart',
  'cross',
  'speech-bubble',
  'chevron',
  'line',
];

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
  const textureInputRef = useRef<HTMLInputElement>(null);

  const activeTool = useToolStore((s) => s.activeTool);
  const setActiveTool = useToolStore((s) => s.setActiveTool);
  const brush = useToolStore((s) => s.brush);
  const calligraphy = useToolStore((s) => s.calligraphy);
  const updateCalligraphy = useToolStore((s) => s.updateCalligraphy);
  const textureStamp = useToolStore((s) => s.textureStamp);
  const updateTextureStamp = useToolStore((s) => s.updateTextureStamp);
  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const backgroundColor = useToolStore((s) => s.backgroundColor);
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

  const texturePreviews = useMemo(
    () =>
      TEXTURE_PRESETS.map((p) => ({
        ...p,
        url: getTexturePreviewDataUrl(p.id),
      })),
    []
  );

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
  const addVectorLayer = useDocumentStore((s) => s.addVectorLayer);
  const addVectorObject = useDocumentStore((s) => s.addVectorObject);

  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const resetZoom100 = useUIStore((s) => s.resetZoom100);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);
  const openResizePixelMaskModal = useUIStore((s) => s.openResizePixelMaskModal);
  const openImportPixelMaskModal = useUIStore((s) => s.openImportPixelMaskModal);

  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;
  const isPixelMask = activeLayer?.type === 'pixel-mask' && Boolean(activeLayer.pixelMask);
  const isVectorLayer =
    activeLayer?.type === 'vector' || activeLayer?.type === 'shape' || activeLayer?.type === 'text';
  const activeShapeKind = shapeToolToKind(activeTool) ?? shapeKind;

  const insertCenteredVectorObject = (kind: VectorShapeKind) => {
    if (!activeDoc) return;
    const layerId =
      activeLayer &&
      (activeLayer.type === 'vector' || activeLayer.type === 'shape' || activeLayer.type === 'text')
        ? activeLayer.id
        : addVectorLayer();
    if (!layerId) return;

    const size = Math.max(48, Math.round(Math.min(activeDoc.width, activeDoc.height) * 0.24));
    const w = kind === 'rect' ? Math.round(size * 1.2) : size;
    const h = kind === 'line' ? Math.round(size * 0.45) : size;
    const x = Math.round((activeDoc.width - w) * 0.5);
    const y = Math.round((activeDoc.height - h) * 0.5);

    const obj = buildVectorShapeObject({
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : `vec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      shapeKind: kind,
      x,
      y,
      width: w,
      height: h,
      lineStart: { x, y: y + h },
      lineEnd: { x: x + w, y },
      fillHex: rgbaToHex(foregroundColor),
      strokeHex: shapeStrokeWidth > 0 ? rgbaToHex(backgroundColor) : null,
      strokeWidth: shapeStrokeWidth,
      cornerRadius: shapeCornerRadius,
    });
    addVectorObject(layerId, obj, `${obj.name} einfügen`);
    setStatusNotification(`${obj.name} mittig auf Vektorebene eingefügt.`);
  };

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

  const handleTextureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      try {
        await setCustomTextureFromDataUrl(dataUrl);
        updateTextureStamp({
          preset: 'custom',
          customDataUrl: dataUrl,
          customName: file.name,
        });
        setStatusNotification(`Eigene Textur geladen: ${file.name}`);
      } catch {
        setStatusNotification('Texturbild konnte nicht geladen werden.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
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
      <input
        ref={textureInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleTextureUpload}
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
                  {PIXEL_MASK_SHAPE_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {SHAPE_LABELS[k]}
                    </option>
                  ))}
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
            <button
              type="button"
              onClick={() => openImportPixelMaskModal(activeLayer.id)}
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#0891b2] border border-[#3a3a44] rounded-sm text-[#67e8f9] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3 h-3" />
              Import...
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

        {!isPixelMask && activeTool === 'texture-stamp' && (
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1 bg-[#141416] border border-[#34343c] rounded-sm p-0.5">
              {texturePreviews.map((tex) => (
                <button
                  key={tex.id}
                  type="button"
                  title={tex.label}
                  aria-label={`Textur ${tex.label}`}
                  onClick={() => updateTextureStamp({ preset: tex.id })}
                  className={`w-5 h-5 rounded-[2px] overflow-hidden border cursor-pointer transition-all ${
                    textureStamp.preset === tex.id
                      ? 'border-[#3b82f6] ring-1 ring-[#3b82f6] scale-105'
                      : 'border-[#3a3a44] opacity-80 hover:opacity-100'
                  }`}
                >
                  <img src={tex.url} alt={tex.label} className="w-full h-full object-cover" />
                </button>
              ))}
              {textureStamp.customDataUrl && (
                <button
                  type="button"
                  title={textureStamp.customName ?? 'Eigene Textur'}
                  aria-label="Eigene Textur wählen"
                  onClick={() => updateTextureStamp({ preset: 'custom' })}
                  className={`w-5 h-5 rounded-[2px] overflow-hidden border cursor-pointer ${
                    textureStamp.preset === 'custom'
                      ? 'border-[#3b82f6] ring-1 ring-[#3b82f6]'
                      : 'border-[#3a3a44] opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={textureStamp.customDataUrl}
                    alt="Eigene Textur"
                    className="w-full h-full object-cover"
                  />
                </button>
              )}
              <button
                type="button"
                title="Eigenes Bild als Textur laden (lokal)"
                aria-label="Eigenes Texturbild laden"
                onClick={() => textureInputRef.current?.click()}
                className="w-5 h-5 rounded-[2px] flex items-center justify-center text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              {(['paint', 'stamp'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateTextureStamp({ mode: m })}
                  className={`px-2 py-0.5 text-[11px] rounded-sm border cursor-pointer whitespace-nowrap ${
                    textureStamp.mode === m
                      ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-white'
                      : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  {m === 'paint' ? 'Malen' : 'Stempel'}
                </button>
              ))}
            </div>
            <CompactSlider
              label="Größe"
              value={textureStamp.size}
              min={8}
              max={300}
              unit="px"
              widthClass="w-16"
              onChange={(size) => updateTextureStamp({ size })}
            />
            <CompactSlider
              label="Skal."
              value={textureStamp.scale}
              min={25}
              max={300}
              unit="%"
              widthClass="w-14"
              onChange={(scale) => updateTextureStamp({ scale })}
            />
            <CompactSlider
              label="Härte"
              value={textureStamp.hardness}
              min={0}
              max={100}
              unit="%"
              widthClass="w-14"
              onChange={(hardness) => updateTextureStamp({ hardness })}
            />
            <CompactSlider
              label="Deckkr."
              value={textureStamp.opacity}
              min={1}
              max={100}
              unit="%"
              widthClass="w-14"
              onChange={(opacity) => updateTextureStamp({ opacity })}
            />
          </div>
        )}

        {!isPixelMask && activeTool === 'pen' && (
          <div className="flex items-center gap-2.5 shrink-0">
            <CompactSlider
              label="Breite"
              value={calligraphy.size}
              min={2}
              max={160}
              unit="px"
              widthClass="w-16"
              onChange={(size) => updateCalligraphy({ size })}
            />
            <CompactSlider
              label="Winkel"
              value={calligraphy.angleDeg}
              min={-90}
              max={90}
              unit="°"
              widthClass="w-16"
              onChange={(angleDeg) => updateCalligraphy({ angleDeg })}
            />
            <div className="flex items-center gap-0.5">
              {[-45, 0, 45].map((ang) => (
                <button
                  key={ang}
                  type="button"
                  onClick={() => updateCalligraphy({ angleDeg: ang })}
                  className={`px-1.5 py-0.5 text-[10px] font-mono-tabular rounded-sm border cursor-pointer ${
                    calligraphy.angleDeg === ang
                      ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-white'
                      : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  {ang}°
                </button>
              ))}
            </div>
            <CompactSlider
              label="Flachheit"
              value={calligraphy.thicknessPct}
              min={5}
              max={100}
              unit="%"
              widthClass="w-14"
              onChange={(thicknessPct) => updateCalligraphy({ thicknessPct })}
            />
            <CompactSlider
              label="Deckkr."
              value={calligraphy.opacity}
              min={1}
              max={100}
              unit="%"
              widthClass="w-14"
              onChange={(opacity) => updateCalligraphy({ opacity })}
            />
            <CompactSlider
              label="Glättung"
              value={calligraphy.smoothing}
              min={0}
              max={100}
              unit="%"
              widthClass="w-14"
              onChange={(smoothing) => updateCalligraphy({ smoothing })}
            />
            <button
              type="button"
              onClick={() => updateCalligraphy({ pressureSize: !calligraphy.pressureSize })}
              className={`px-2 py-0.5 text-[11px] rounded-sm border cursor-pointer whitespace-nowrap ${
                calligraphy.pressureSize
                  ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                  : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa] hover:text-white'
              }`}
            >
              Stiftdruck
            </button>
          </div>
        )}

        {!isPixelMask && isFreeformPolygonTool(activeTool) && (
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[11px] text-[#d4d4d8] whitespace-nowrap">
              Klick = Eckpunkt · Doppelklick / Enter / Startpunkt = Abschließen · Esc = Abbrechen
            </span>
            <button
              type="button"
              onClick={() => insertCenteredVectorObject('hexagon')}
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#3b82f6] border border-[#3a3a44] rounded-sm text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              6-Eck einfügen
            </button>
            <CompactSlider
              label="Kontur"
              value={shapeStrokeWidth}
              min={0}
              max={64}
              unit="px"
              widthClass="w-16"
              onChange={setShapeStrokeWidth}
            />
          </div>
        )}

        {!isPixelMask && (isShapeDragTool(activeTool) || (isVectorLayer && !isFreeformPolygonTool(activeTool) && activeTool !== 'text' && activeTool !== 'crop' && activeTool !== 'hand' && activeTool !== 'eyedropper')) && (
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 bg-[#141416] border border-[#34343c] rounded-sm p-0.5">
              {VECTOR_SHAPE_BUTTONS.map((item) => {
                const selected = activeTool === item.toolId || (isShapeDragTool(activeTool) && activeShapeKind === item.kind);
                return (
                  <button
                    key={item.toolId}
                    type="button"
                    title={`${item.label} auf Vektorebene zeichnen (U)`}
                    aria-label={item.label}
                    onClick={() => {
                      setShapeKind(item.kind);
                      setActiveTool(item.toolId);
                    }}
                    className={`flex items-center justify-center w-6 h-6 rounded-sm cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#3b82f6] text-white'
                        : 'text-[#d4d4d8] hover:text-white hover:bg-[#2a2a30]'
                    }`}
                  >
                    {item.icon}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => insertCenteredVectorObject(activeShapeKind === 'polygon' ? 'hexagon' : activeShapeKind)}
              title="Ausgewähltes Objekt mittig auf die Vektorebene einfügen"
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#3b82f6] border border-[#3a3a44] rounded-sm text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              Mittig einfügen
            </button>
            <CompactSlider
              label={activeShapeKind === 'line' ? 'Stärke' : 'Kontur'}
              value={activeShapeKind === 'line' ? Math.max(2, shapeStrokeWidth) : shapeStrokeWidth}
              min={activeShapeKind === 'line' ? 1 : 0}
              max={64}
              unit="px"
              widthClass="w-14"
              onChange={setShapeStrokeWidth}
            />
            {activeShapeKind === 'rect' && (
              <CompactSlider
                label="Radius"
                value={shapeCornerRadius}
                min={0}
                max={200}
                unit="px"
                widthClass="w-14"
                onChange={setShapeCornerRadius}
              />
            )}
          </div>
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
        {activeDoc?.selection && (() => {
          const isRaster = activeLayer?.type === 'raster';
          return (
            <div className="flex items-center gap-1.5 pl-3 border-l border-[#34343c] shrink-0">
              <span className="text-[11px] text-[#93c5fd] font-medium whitespace-nowrap">
                Auswahl:
              </span>
              <button
                type="button"
                disabled={!isRaster}
                title={isRaster ? 'Auswahl mit Vordergrundfarbe füllen' : 'Nur auf Malebenen (Raster) verfügbar'}
                onClick={() => fillSelection(foregroundColor)}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Füllen
              </button>
              <button
                type="button"
                disabled={!isRaster}
                title={isRaster ? 'Auswahl auf neue Ebene kopieren (Strg+J)' : 'Nur auf Malebenen (Raster) verfügbar'}
                onClick={copySelectionToNewLayer}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
                disabled={!isRaster}
                title={isRaster ? 'Pixel in der Auswahl löschen (Entf)' : 'Nur auf Malebenen (Raster) verfügbar'}
                onClick={deleteSelectionPixels}
                className="px-2 py-0.5 text-[11px] bg-[#7f1d1d]/30 hover:bg-[#991b1b]/50 border border-[#ef4444]/40 rounded-sm text-[#fca5a5] whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
          );
        })()}
      </div>
    </div>
  );
};
