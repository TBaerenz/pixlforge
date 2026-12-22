import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Grid3X3, Upload } from 'lucide-react';
import { PIXEL_MASK_PALETTE_25 } from '../../core/engine/pixelMaskOps';
import { hexToRgba, hsbToRgba, rgbaToHex, rgbaToHsb } from '../../core/math/color';
import { useDocumentStore } from '../../store/documentStore';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';

const WHEEL_SIZE = 152;
const WHEEL_RADIUS = WHEEL_SIZE / 2;

export const PixelMaskColorPanel: React.FC = () => {
  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const togglePixelMaskGrid = useDocumentStore((s) => s.togglePixelMaskGrid);

  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;

  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const setForegroundColor = useToolStore((s) => s.setForegroundColor);
  const recentColors = useToolStore((s) => s.recentColors);
  const addRecentColor = useToolStore((s) => s.addRecentColor);
  const setPixelMaskErase = useToolStore((s) => s.setPixelMaskErase);

  const openResizePixelMaskModal = useUIStore((s) => s.openResizePixelMaskModal);
  const openImportPixelMaskModal = useUIStore((s) => s.openImportPixelMaskModal);

  const [recentExpanded, setRecentExpanded] = useState(false);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const wheelCanvasRef = useRef<HTMLCanvasElement>(null);

  const gridW = activeLayer?.pixelMask?.gridWidth ?? 100;
  const gridH = activeLayer?.pixelMask?.gridHeight ?? 100;
  const [draftW, setDraftW] = useState(String(gridW));
  const [draftH, setDraftH] = useState(String(gridH));

  useEffect(() => {
    setDraftW(String(gridW));
    setDraftH(String(gridH));
  }, [activeLayer?.id, gridW, gridH]);

  const hsb = rgbaToHsb(foregroundColor);
  const currentHex = rgbaToHex(foregroundColor).toUpperCase();

  // Render HSV color wheel reflecting current brightness (V)
  useEffect(() => {
    if (!activeLayer || activeLayer.type !== 'pixel-mask') return;
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(WHEEL_SIZE, WHEEL_SIZE);
    const data = img.data;
    const brightness = Math.max(0.15, hsb.b / 100);

    for (let y = 0; y < WHEEL_SIZE; y++) {
      for (let x = 0; x < WHEEL_SIZE; x++) {
        const dx = x - WHEEL_RADIUS + 0.5;
        const dy = y - WHEEL_RADIUS + 0.5;
        const dist = Math.hypot(dx, dy);
        const idx = (y * WHEEL_SIZE + x) * 4;
        if (dist > WHEEL_RADIUS - 0.5) {
          data[idx + 3] = 0;
          continue;
        }
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const hue = (angle + 360) % 360;
        const sat = Math.min(100, (dist / (WHEEL_RADIUS - 1)) * 100);
        const rgb = hsbToRgba({ h: hue, s: sat, b: brightness * 100 }, 1);
        data[idx] = rgb.r;
        data[idx + 1] = rgb.g;
        data[idx + 2] = rgb.b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [activeLayer?.type, hsb.b]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!activeLayer || activeLayer.type !== 'pixel-mask' || !activeLayer.pixelMask) {
    return null;
  }

  const pickColor = (hex: string) => {
    const rgba = hexToRgba(hex, 1);
    setForegroundColor(rgba);
    setPixelMaskErase(false);
    addRecentColor(hex);
  };

  const pickFromWheel = (clientX: number, clientY: number, commitRecent: boolean) => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const maxR = rect.width / 2 - 1;
    const dist = Math.min(maxR, Math.hypot(dx, dy));
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const sat = (dist / maxR) * 100;
    const nextColor = hsbToRgba(
      { h: Math.round(hue), s: Math.round(sat), b: Math.max(1, hsb.b) },
      1
    );
    setForegroundColor(nextColor);
    setPixelMaskErase(false);
    if (commitRecent) {
      addRecentColor(rgbaToHex(nextColor));
    }
  };

  const markerAngle = (hsb.h * Math.PI) / 180;
  const markerDist = (hsb.s / 100) * (WHEEL_RADIUS - 2);
  const markerX = WHEEL_RADIUS + Math.cos(markerAngle) * markerDist;
  const markerY = WHEEL_RADIUS + Math.sin(markerAngle) * markerDist;

  const alwaysVisibleRecent = recentColors.slice(0, 5);
  const extraRecent = recentColors.slice(5);

  const openResize = () => {
    const nw = Math.max(1, Math.min(2048, Math.round(parseFloat(draftW) || gridW)));
    const nh = Math.max(1, Math.min(2048, Math.round(parseFloat(draftH) || gridH)));
    openResizePixelMaskModal(activeLayer.id, nw, nh);
  };

  return (
    <aside className="w-52 bg-[#1b1b1f] border-l border-[#34343c] flex flex-col shrink-0 select-none overflow-y-auto">
      {/* Header */}
      <div className="px-2.5 py-2 border-b border-[#34343c] bg-[#212126] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Grid3X3 className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
          <span className="text-[11px] font-semibold text-white truncate">
            Pixelmaske
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="w-4 h-4 rounded-[2px] border border-white/60 shadow-sm"
            style={{ backgroundColor: currentHex }}
            title={`Aktive Farbe: ${currentHex}`}
          />
          <span className="text-[10px] font-mono-tabular text-[#d4d4d8]">
            {currentHex}
          </span>
        </div>
      </div>

      <div className="p-2.5 space-y-3">
        {/* Recent Colors: 5 always visible + expandable rest */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setRecentExpanded((v) => !v)}
            className="w-full flex items-center justify-between text-[10px] font-medium text-[#a1a1aa] hover:text-white cursor-pointer"
          >
            <span>Zuletzt verwendet</span>
            <span className="flex items-center gap-0.5 text-[10px]">
              {extraRecent.length > 0 && (
                <span className="font-mono-tabular text-[#71717a]">
                  +{extraRecent.length}
                </span>
              )}
              {recentExpanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
            </span>
          </button>

          <div className="grid grid-cols-5 gap-1">
            {alwaysVisibleRecent.map((hex) => {
              const selected = currentHex === hex.toUpperCase();
              return (
                <button
                  key={`recent-top-${hex}`}
                  type="button"
                  title={hex}
                  onClick={() => pickColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-6 rounded-[3px] border cursor-pointer transition-transform hover:scale-105 ${
                    selected
                      ? 'border-white ring-2 ring-[#3b82f6] z-10'
                      : 'border-[#3a3a44]'
                  }`}
                />
              );
            })}
          </div>

          {recentExpanded && (
            <div className="pt-1 border-t border-[#2d2d35]">
              {extraRecent.length > 0 ? (
                <div className="grid grid-cols-5 gap-1">
                  {extraRecent.map((hex) => {
                    const selected = currentHex === hex.toUpperCase();
                    return (
                      <button
                        key={`recent-extra-${hex}`}
                        type="button"
                        title={hex}
                        onClick={() => pickColor(hex)}
                        style={{ backgroundColor: hex }}
                        className={`h-6 rounded-[3px] border cursor-pointer transition-transform hover:scale-105 ${
                          selected
                            ? 'border-white ring-2 ring-[#3b82f6] z-10'
                            : 'border-[#3a3a44]'
                        }`}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="text-[10px] text-[#71717a] text-center py-1">
                  Noch keine weiteren Farben
                </div>
              )}
            </div>
          )}
        </div>

        {/* 25 Quick Colors (5x5 Grid) */}
        <div className="space-y-1.5 pt-2 border-t border-[#34343c]">
          <div className="text-[10px] font-medium text-[#a1a1aa]">
            25 Schnellfarben
          </div>
          <div className="grid grid-cols-5 gap-1">
            {PIXEL_MASK_PALETTE_25.map((hex) => {
              const selected = currentHex === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  onClick={() => pickColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-7 rounded-[3px] border cursor-pointer transition-transform hover:scale-105 ${
                    selected
                      ? 'border-white ring-2 ring-[#3b82f6] z-10'
                      : 'border-[#3a3a44]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Interactive HSV Color Wheel */}
        <div className="space-y-2 pt-2 border-t border-[#34343c]">
          <div className="text-[10px] font-medium text-[#a1a1aa]">
            Farbenrad
          </div>
          <div className="flex justify-center">
            <div className="relative" style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}>
              <canvas
                ref={wheelCanvasRef}
                width={WHEEL_SIZE}
                height={WHEEL_SIZE}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pickFromWheel(e.clientX, e.clientY, false);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) pickFromWheel(e.clientX, e.clientY, false);
                }}
                onPointerUp={(e) => {
                  pickFromWheel(e.clientX, e.clientY, true);
                }}
                className="block rounded-full cursor-crosshair touch-none shadow-inner"
              />
              <div
                style={{ left: `${markerX}px`, top: `${markerY}px` }}
                className="pointer-events-none absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.75)]"
              />
            </div>
          </div>

          {/* Brightness slider + manual input */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
              <span>Helligkeit</span>
              <div className="flex items-center bg-[#141416] border border-[#34343c] rounded-sm px-1">
                <input
                  type="number"
                  aria-label="Helligkeit Prozent"
                  min={0}
                  max={100}
                  value={hsb.b}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isNaN(parsed)) {
                      const b = Math.max(0, Math.min(100, Math.round(parsed)));
                      setForegroundColor(hsbToRgba({ ...hsb, b }, 1));
                    }
                  }}
                  className="w-8 bg-transparent font-mono-tabular text-[#e4e4e7] text-right outline-none"
                />
                <span className="text-[#71717a] ml-0.5">%</span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={hsb.b}
              onChange={(e) =>
                setForegroundColor(hsbToRgba({ ...hsb, b: Number(e.target.value) }, 1))
              }
              className="w-full h-2 accent-[#3b82f6] cursor-pointer"
            />
          </div>

          {/* Manual Hex input */}
          <label className="flex items-center justify-between gap-2 text-[10px] text-[#a1a1aa]">
            <span>HEX</span>
            <input
              type="text"
              value={hexDraft ?? currentHex}
              onChange={(e) => setHexDraft(e.target.value)}
              onBlur={() => {
                if (hexDraft !== null) {
                  pickColor(hexDraft);
                  setHexDraft(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hexDraft !== null) {
                  pickColor(hexDraft);
                  setHexDraft(null);
                  e.currentTarget.blur();
                }
              }}
              className="w-24 bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-0.5 text-[11px] font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
            />
          </label>
        </div>

        {/* Pixelmaske Dimensions + Resize Trigger */}
        <div className="space-y-2 pt-2 border-t border-[#34343c]">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-medium text-[#a1a1aa]">Rastergröße (Pixel)</span>
            <label className="flex items-center gap-1 text-[#d4d4d8] cursor-pointer">
              <input
                type="checkbox"
                checked={activeLayer.pixelMask.showGrid}
                onChange={() => togglePixelMaskGrid(activeLayer.id)}
                className="accent-[#3b82f6]"
              />
              <span>Raster</span>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-0.5">
              <span className="text-[9px] text-[#71717a]">Breite</span>
              <input
                type="number"
                aria-label="Pixelmaske Breite"
                min={1}
                max={2048}
                value={draftW}
                onChange={(e) => setDraftW(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') openResize();
                }}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 text-[11px] font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[9px] text-[#71717a]">Höhe</span>
              <input
                type="number"
                aria-label="Pixelmaske Höhe"
                min={1}
                max={2048}
                value={draftH}
                onChange={(e) => setDraftH(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') openResize();
                }}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 text-[11px] font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={openResize}
            className="w-full py-1.5 text-[11px] font-medium bg-[#2a2a30] hover:bg-[#3b82f6] border border-[#3a3a44] text-[#ececef] hover:text-white rounded-sm cursor-pointer transition-colors"
          >
            Größe ändern...
          </button>
          <button
            type="button"
            onClick={() => openImportPixelMaskModal(activeLayer.id)}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium bg-[#0e7490]/25 hover:bg-[#0891b2] border border-[#22d3ee]/50 text-[#a5f3fc] hover:text-white rounded-sm cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Bild / Pixel importieren...</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
