import React, { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Grid3X3, Maximize2, Move, X } from 'lucide-react';
import { sharedTextureManager } from '../../core/engine/TextureManager';
import { computeAnchorOffset } from '../../core/engine/pixelMaskOps';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';
import type { PixelMaskResizeAnchor, PixelMaskResizeMode } from '../../types';

const ANCHORS: ReadonlyArray<{ id: PixelMaskResizeAnchor; label: string }> = [
  { id: 'top-left', label: 'Oben links' },
  { id: 'top', label: 'Oben' },
  { id: 'top-right', label: 'Oben rechts' },
  { id: 'left', label: 'Links' },
  { id: 'center', label: 'Zentriert' },
  { id: 'right', label: 'Rechts' },
  { id: 'bottom-left', label: 'Unten links' },
  { id: 'bottom', label: 'Unten' },
  { id: 'bottom-right', label: 'Unten rechts' },
];

export const PixelMaskResizeModal: React.FC = () => {
  const activeModal = useUIStore((s) => s.activeModal);
  const target = useUIStore((s) => s.pixelMaskResizeTarget);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);

  const documents = useDocumentStore((s) => s.documents);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const resizePixelMaskLayer = useDocumentStore((s) => s.resizePixelMaskLayer);

  const activeDoc = documents.find((d) => d.id === activeDocumentId);
  const layer =
    target && activeDoc
      ? activeDoc.layers.find((l) => l.id === target.layerId && l.type === 'pixel-mask')
      : undefined;

  const isOpen = activeModal === 'resize-pixel-mask' && Boolean(layer && target);

  const oldW = layer?.pixelMask?.gridWidth ?? 1;
  const oldH = layer?.pixelMask?.gridHeight ?? 1;

  const [newW, setNewW] = useState(oldW);
  const [newH, setNewH] = useState(oldH);
  const [mode, setMode] = useState<PixelMaskResizeMode>('anchor');
  const [anchor, setAnchor] = useState<PixelMaskResizeAnchor>('center');
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origOffX: number;
    origOffY: number;
    scale: number;
  }>({ active: false, startX: 0, startY: 0, origOffX: 0, origOffY: 0, scale: 1 });

  useEffect(() => {
    if (isOpen && target && layer?.pixelMask) {
      const tw = Math.max(1, Math.min(2048, Math.round(target.initialWidth)));
      const th = Math.max(1, Math.min(2048, Math.round(target.initialHeight)));
      setNewW(tw);
      setNewH(th);
      setMode('anchor');
      setAnchor('center');
      const off = computeAnchorOffset(layer.pixelMask.gridWidth, layer.pixelMask.gridHeight, tw, th, 'center');
      setOffsetX(off.offsetX);
      setOffsetY(off.offsetY);
    }
  }, [isOpen, target?.layerId, target?.initialWidth, target?.initialHeight]); // eslint-disable-line react-hooks/exhaustive-deps

  const clampedW = Math.max(1, Math.min(2048, Math.round(newW || oldW)));
  const clampedH = Math.max(1, Math.min(2048, Math.round(newH || oldH)));

  const handleSelectAnchor = (nextAnchor: PixelMaskResizeAnchor) => {
    setAnchor(nextAnchor);
    const off = computeAnchorOffset(oldW, oldH, clampedW, clampedH, nextAnchor);
    setOffsetX(off.offsetX);
    setOffsetY(off.offsetY);
  };

  useEffect(() => {
    if (mode === 'anchor') {
      const off = computeAnchorOffset(oldW, oldH, clampedW, clampedH, anchor);
      setOffsetX(off.offsetX);
      setOffsetY(off.offsetY);
    }
  }, [clampedW, clampedH]); // eslint-disable-line react-hooks/exhaustive-deps

  // Draw crisp live preview (wait one animation frame so Radix Portal canvas ref is mounted)
  useEffect(() => {
    if (!isOpen || !layer) return;
    let raf = 0;
    const draw = () => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const surf = sharedTextureManager.getSurface(layer.id);
      const boxW = canvas.width;
      const boxH = canvas.height;
      ctx.clearRect(0, 0, boxW, boxH);

    // Subtle dark surround
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, boxW, boxH);

    const pad = 24;
    const availW = boxW - pad * 2;
    const availH = boxH - pad * 2;

    ctx.imageSmoothingEnabled = false;

    const drawChecker = (x: number, y: number, w: number, h: number, cell = 8) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      for (let cy = y; cy < y + h; cy += cell) {
        for (let cx = x; cx < x + w; cx += cell) {
          const even = (Math.floor((cx - x) / cell) + Math.floor((cy - y) / cell)) % 2 === 0;
          ctx.fillStyle = even ? '#26262c' : '#1e1e24';
          ctx.fillRect(cx, cy, cell, cell);
        }
      }
      ctx.restore();
    };

    if (mode === 'scale') {
      const scale = Math.min(availW / clampedW, availH / clampedH);
      const dw = clampedW * scale;
      const dh = clampedH * scale;
      const dx = (boxW - dw) * 0.5;
      const dy = (boxH - dh) * 0.5;
      drawChecker(dx, dy, dw, dh);
      if (surf) {
        ctx.drawImage(surf.canvas, 0, 0, oldW, oldH, dx, dy, dw, dh);
      }
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);
      dragRef.current.scale = scale;
      return;
    }

    // Anchor / Crop-or-Expand mode: show union bounding box of old canvas and new canvas
    const minX = Math.min(0, offsetX);
    const minY = Math.min(0, offsetY);
    const maxX = Math.max(oldW, offsetX + clampedW);
    const maxY = Math.max(oldH, offsetY + clampedH);
    // Actually in offsetX, offsetY coordinates: old sits at (offsetX, offsetY), new sits at (0, 0)
    const uMinX = Math.min(0, offsetX);
    const uMinY = Math.min(0, offsetY);
    const uMaxX = Math.max(clampedW, offsetX + oldW);
    const uMaxY = Math.max(clampedH, offsetY + oldH);
    void minX; void minY; void maxX; void maxY;

    const unionW = Math.max(1, uMaxX - uMinX);
    const unionH = Math.max(1, uMaxY - uMinY);
    const scale = Math.min(availW / unionW, availH / unionH);
    dragRef.current.scale = scale;

    const originX = (boxW - unionW * scale) * 0.5 - uMinX * scale;
    const originY = (boxH - unionH * scale) * 0.5 - uMinY * scale;

    // New frame coordinates
    const nx = originX;
    const ny = originY;
    const nw = clampedW * scale;
    const nh = clampedH * scale;

    // Old image coordinates (placed at offsetX, offsetY inside new frame)
    const ox = originX + offsetX * scale;
    const oy = originY + offsetY * scale;
    const ow = oldW * scale;
    const oh = oldH * scale;

    // Draw new canvas checkerboard
    drawChecker(nx, ny, nw, nh);

    // Draw existing artwork
    if (surf) {
      ctx.drawImage(surf.canvas, 0, 0, oldW, oldH, ox, oy, ow, oh);
    }

    // Dim removed parts of old artwork outside the new frame
    ctx.save();
    ctx.fillStyle = 'rgba(220, 38, 38, 0.42)';
    ctx.beginPath();
    ctx.rect(ox, oy, ow, oh);
    ctx.rect(nx, ny, nw, nh);
    ctx.fill('evenodd');
    ctx.restore();

    // Old bounds dashed subtle border
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox, oy, ow, oh);
    ctx.restore();

    // New kept/target frame border
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.strokeRect(nx, ny, nw, nh);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, layer, mode, oldW, oldH, clampedW, clampedH, offsetX, offsetY]);

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'anchor') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origOffX: offsetX,
      origOffY: offsetY,
      scale: dragRef.current.scale || 1,
    };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || mode !== 'anchor') return;
    const dx = Math.round((e.clientX - dragRef.current.startX) / Math.max(0.05, dragRef.current.scale));
    const dy = Math.round((e.clientY - dragRef.current.startY) / Math.max(0.05, dragRef.current.scale));
    setOffsetX(dragRef.current.origOffX + dx);
    setOffsetY(dragRef.current.origOffY + dy);
  };

  const handlePreviewPointerUp = () => {
    dragRef.current.active = false;
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!layer) return;
    resizePixelMaskLayer(layer.id, clampedW, clampedH, mode, offsetX, offsetY);
    setActiveModal('none');
    setStatusNotification(
      `Pixelmaske auf ${clampedW} × ${clampedH} px ${mode === 'scale' ? 'skaliert' : 'angepasst'} (Strg+Z macht rückgängig).`
    );
  };

  const isShrinking = clampedW < oldW || clampedH < oldH;
  const isEnlarging = clampedW > oldW || clampedH > oldH;

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && setActiveModal('none')}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[560px] max-w-[95vw] bg-[#212126] border border-[#3a3a44] rounded-md shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#34343c] bg-[#1b1b1f]">
            <Dialog.Title className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Grid3X3 className="w-4 h-4 text-[#60a5fa]" />
              Pixelmasken-Größe ändern ({oldW} × {oldH} → {clampedW} × {clampedH} px)
            </Dialog.Title>
            <Dialog.Close className="p-1 text-[#a1a1aa] hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleApply} className="p-4 space-y-4 text-[12px]">
            {/* Size inputs + Mode switch */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="text-[10px] text-[#a1a1aa]">Neue Breite</span>
                <input
                  type="number"
                  min={1}
                  max={2048}
                  value={newW}
                  onChange={(e) => setNewW(Number(e.target.value))}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-[#a1a1aa]">Neue Höhe</span>
                <input
                  type="number"
                  min={1}
                  max={2048}
                  value={newH}
                  onChange={(e) => setNewH(Number(e.target.value))}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
              <div className="col-span-2 space-y-1">
                <span className="text-[10px] text-[#a1a1aa] block">Methode</span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setMode('anchor')}
                    className={`flex items-center justify-center gap-1 py-1 text-[11px] rounded-sm border cursor-pointer ${
                      mode === 'anchor'
                        ? 'bg-[#3b82f6]/25 border-[#3b82f6] text-white'
                        : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
                    }`}
                  >
                    <Move className="w-3 h-3" />
                    Ausschnitt / Rand
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('scale')}
                    className={`flex items-center justify-center gap-1 py-1 text-[11px] rounded-sm border cursor-pointer ${
                      mode === 'scale'
                        ? 'bg-[#3b82f6]/25 border-[#3b82f6] text-white'
                        : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" />
                    Skalieren
                  </button>
                </div>
              </div>
            </div>

            {/* Preview + 3x3 Anchor Picker */}
            <div className="flex flex-col sm:flex-row gap-3 items-start">
              <div className="flex-1 w-full space-y-1.5">
                <canvas
                  ref={previewCanvasRef}
                  width={360}
                  height={240}
                  onPointerDown={handlePreviewPointerDown}
                  onPointerMove={handlePreviewPointerMove}
                  onPointerUp={handlePreviewPointerUp}
                  onPointerCancel={handlePreviewPointerUp}
                  className={`w-full h-[220px] rounded-sm border border-[#3a3a44] bg-[#141416] touch-none ${
                    mode === 'anchor' ? 'cursor-move' : 'cursor-default'
                  }`}
                />
                <p className="text-[10px] text-[#a1a1aa]">
                  {mode === 'scale'
                    ? 'Der gesamte Inhalt wird pixelgenau (Nearest-Neighbor) auf die neue Größe skaliert.'
                    : isShrinking
                    ? 'Rot markierte Bereiche werden abgeschnitten. Ziehe das Bild in der Vorschau oder nutze den Anker.'
                    : isEnlarging
                    ? 'Blauer Rahmen = neue Größe. Ziehe das Bild in der Vorschau oder wähle den Anker für die Erweiterung.'
                    : 'Ziehe die Vorschau, um den Inhalt zu verschieben.'}
                </p>
              </div>

              {mode === 'anchor' && (
                <div className="w-full sm:w-36 shrink-0 space-y-2.5">
                  <div className="space-y-1">
                    <span className="text-[10px] text-[#a1a1aa] block">
                      Ankerpunkt (Position)
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#1b1b1f] border border-[#34343c] rounded-sm">
                      {ANCHORS.map((a) => {
                        const active = anchor === a.id;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            title={a.label}
                            onClick={() => handleSelectAnchor(a.id)}
                            className={`h-8 rounded-sm border flex items-center justify-center cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#3b82f6] border-[#60a5fa] text-white'
                                : 'bg-[#2a2a30] border-[#3a3a44] hover:bg-[#34343c]'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                active ? 'bg-white' : 'bg-[#71717a]'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#a1a1aa]">Versatz X</span>
                      <input
                        type="number"
                        value={offsetX}
                        onChange={(e) => setOffsetX(Math.round(Number(e.target.value) || 0))}
                        className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 text-[11px] font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#a1a1aa]">Versatz Y</span>
                      <input
                        type="number"
                        value={offsetY}
                        onChange={(e) => setOffsetY(Math.round(Number(e.target.value) || 0))}
                        className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 text-[11px] font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#34343c]">
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="px-3 py-1.5 text-[12px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#3a3a44] rounded-sm text-[#e4e4e7] cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-[12px] font-medium bg-[#3b82f6] hover:bg-[#2563eb] rounded-sm text-white cursor-pointer"
              >
                Übernehmen
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
