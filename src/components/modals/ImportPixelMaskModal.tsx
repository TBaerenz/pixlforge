import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Grid3X3, Lock, Unlock, Upload, X } from 'lucide-react';
import {
  loadPixelSourceFile,
  resampleToPixelMask,
  type LoadedPixelSource,
  type PixelSampleMode,
} from '../../core/engine/pixelImport';
import { useDocumentStore } from '../../store/documentStore';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';

const ACCEPT_EXTENSIONS = '.png,.jpg,.jpeg,.webp,.gif,.bmp,.ico,.svg,.pxm,.json,.txt,.csv,.hex';
const QUICK_SIZES = [16, 32, 64, 100, 128];

export const ImportPixelMaskModal: React.FC = () => {
  const activeModal = useUIStore((s) => s.activeModal);
  const preferredTargetLayerId = useUIStore((s) => s.pixelMaskImportTargetLayerId);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);
  const setActiveTool = useToolStore((s) => s.setActiveTool);

  const documents = useDocumentStore((s) => s.documents);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const importPixelMaskLayer = useDocumentStore((s) => s.importPixelMaskLayer);
  const replacePixelMaskLayerImage = useDocumentStore((s) => s.replacePixelMaskLayerImage);

  const activeDoc = documents.find((d) => d.id === activeDocumentId);
  const targetLayer = useMemo(() => {
    if (!activeDoc) return null;
    if (preferredTargetLayerId) {
      const found = activeDoc.layers.find(
        (l) => l.id === preferredTargetLayerId && l.type === 'pixel-mask'
      );
      if (found) return found;
    }
    const active = activeDoc.layers.find((l) => l.id === activeDoc.activeLayerId);
    return active?.type === 'pixel-mask' ? active : null;
  }, [activeDoc, preferredTargetLayerId]);

  const isOpen = activeModal === 'import-pixel-mask';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const [source, setSource] = useState<LoadedPixelSource | null>(null);
  const [layerName, setLayerName] = useState('');
  const [targetW, setTargetW] = useState(32);
  const [targetH, setTargetH] = useState(32);
  const [widthDraft, setWidthDraft] = useState('32');
  const [heightDraft, setHeightDraft] = useState('32');
  const [lockAspect, setLockAspect] = useState(true);
  const [sampleMode, setSampleMode] = useState<PixelSampleMode>('nearest');
  const [snapPalette25, setSnapPalette25] = useState(false);
  const [destination, setDestination] = useState<'new' | 'replace'>('new');
  const [keepMaskSize, setKeepMaskSize] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setWidthDraft(String(targetW));
  }, [targetW]);

  useEffect(() => {
    setHeightDraft(String(targetH));
  }, [targetH]);

  // Reset modal defaults whenever opened
  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setDestination(targetLayer ? 'replace' : 'new');
      setKeepMaskSize(false);
    } else {
      setSource(null);
      setErrorMsg(null);
      setLoading(false);
      setIsDraggingOver(false);
    }
  }, [isOpen, targetLayer?.id, preferredTargetLayerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveW =
    destination === 'replace' && keepMaskSize && targetLayer?.pixelMask
      ? targetLayer.pixelMask.gridWidth
      : Math.max(1, Math.min(2048, Math.round(targetW || 1)));
  const effectiveH =
    destination === 'replace' && keepMaskSize && targetLayer?.pixelMask
      ? targetLayer.pixelMask.gridHeight
      : Math.max(1, Math.min(2048, Math.round(targetH || 1)));

  const handleLoadFile = async (file: File) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const loaded = await loadPixelSourceFile(file);
      setSource(loaded);
      setLayerName(loaded.suggestedLayerName);

      // Default to detected pixel-art grid if found, otherwise cap giant photos cleanly to 128px max side
      if (loaded.detection.isUpscaledPixelArt) {
        setTargetW(loaded.detection.detectedGridW);
        setTargetH(loaded.detection.detectedGridH);
        setSampleMode('nearest');
      } else if (loaded.sourceWidth <= 256 && loaded.sourceHeight <= 256) {
        setTargetW(loaded.sourceWidth);
        setTargetH(loaded.sourceHeight);
        setSampleMode('nearest');
      } else {
        const scale = 128 / Math.max(loaded.sourceWidth, loaded.sourceHeight);
        setTargetW(Math.max(1, Math.round(loaded.sourceWidth * scale)));
        setTargetH(Math.max(1, Math.round(loaded.sourceHeight * scale)));
        setSampleMode('majority');
      }
      setLockAspect(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Datei konnte nicht als Pixelmaske geladen werden.'
      );
      setSource(null);
    } finally {
      setLoading(false);
    }
  };

  const handleWidthChange = (raw: number) => {
    const nextW = Math.max(1, Math.min(2048, Math.round(raw || 1)));
    setTargetW(nextW);
    if (lockAspect && source && source.sourceWidth > 0) {
      setTargetH(
        Math.max(1, Math.min(2048, Math.round((nextW * source.sourceHeight) / source.sourceWidth)))
      );
    }
  };

  const handleHeightChange = (raw: number) => {
    const nextH = Math.max(1, Math.min(2048, Math.round(raw || 1)));
    setTargetH(nextH);
    if (lockAspect && source && source.sourceHeight > 0) {
      setTargetW(
        Math.max(1, Math.min(2048, Math.round((nextH * source.sourceWidth) / source.sourceHeight)))
      );
    }
  };

  // Live crisp preview with square 1:1 pixels
  useEffect(() => {
    if (!isOpen || !source) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = resampleToPixelMask(source.canvas, effectiveW, effectiveH, sampleMode, snapPalette25);
    const tmp = document.createElement('canvas');
    tmp.width = imgData.width;
    tmp.height = imgData.height;
    const tctx = tmp.getContext('2d');
    if (tctx) tctx.putImageData(imgData, 0, 0);

    const bw = canvas.width;
    const bh = canvas.height;
    ctx.clearRect(0, 0, bw, bh);
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, bw, bh);

    const pad = 16;
    const scale = Math.min((bw - pad * 2) / imgData.width, (bh - pad * 2) / imgData.height);
    const dw = imgData.width * scale;
    const dh = imgData.height * scale;
    const dx = (bw - dw) * 0.5;
    const dy = (bh - dh) * 0.5;

    // Transparency checkerboard
    const cell = 8;
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    for (let cy = dy; cy < dy + dh; cy += cell) {
      for (let cx = dx; cx < dx + dw; cx += cell) {
        const even = (Math.floor((cx - dx) / cell) + Math.floor((cy - dy) / cell)) % 2 === 0;
        ctx.fillStyle = even ? '#26262c' : '#1e1e24';
        ctx.fillRect(cx, cy, cell, cell);
      }
    }
    ctx.restore();

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, imgData.width, imgData.height, dx, dy, dw, dh);

    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(dx, dy, dw, dh);
  }, [isOpen, source, effectiveW, effectiveH, sampleMode, snapPalette25]);

  const handleConfirmImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!source) return;
    const imgData = resampleToPixelMask(source.canvas, effectiveW, effectiveH, sampleMode, snapPalette25);

    if (destination === 'replace' && targetLayer) {
      replacePixelMaskLayerImage(
        targetLayer.id,
        imgData,
        `Import in ${targetLayer.name} (${effectiveW}×${effectiveH})`
      );
      setStatusNotification(
        `${source.fileName} in Pixelmaske „${targetLayer.name}“ (${effectiveW} × ${effectiveH} px) importiert.`
      );
    } else {
      importPixelMaskLayer(imgData, layerName.trim() || source.suggestedLayerName);
      setStatusNotification(
        `Neue Pixelmaske „${layerName.trim() || source.suggestedLayerName}“ (${effectiveW} × ${effectiveH} px) erstellt.`
      );
    }
    setActiveTool('brush');
    setActiveModal('none');
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && setActiveModal('none')}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[560px] max-w-[95vw] max-h-[92vh] overflow-y-auto bg-[#212126] border border-[#3a3a44] rounded-md shadow-2xl">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#34343c] bg-[#1b1b1f]">
            <Dialog.Title className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Grid3X3 className="w-4 h-4 text-[#22d3ee]" />
              Pixeldatei / Bild in Pixelmaske importieren
            </Dialog.Title>
            <Dialog.Close className="p-1 text-[#a1a1aa] hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleConfirmImport} className="p-4 space-y-3.5 text-[12px]">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_EXTENSIONS}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleLoadFile(file);
                e.target.value = '';
              }}
            />

            {/* Drop zone / File selector */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleLoadFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-md px-4 py-4 text-center cursor-pointer transition-colors ${
                isDraggingOver
                  ? 'border-[#22d3ee] bg-[#22d3ee]/10 text-white'
                  : 'border-[#3a3a44] bg-[#18181c] hover:border-[#60a5fa] text-[#d4d4d8]'
              }`}
            >
              <Upload className="w-5 h-5 mx-auto mb-1.5 text-[#60a5fa]" />
              <div className="text-[12px] font-medium">
                {loading
                  ? 'Datei wird lokal analysiert...'
                  : source
                  ? `${source.fileName} (${source.sourceWidth} × ${source.sourceHeight} px) — klicken zum Wechseln`
                  : 'Pixeldatei oder Bild hier ablegen oder klicken'}
              </div>
              <div className="text-[10px] text-[#71717a] mt-0.5">
                PNG, WebP, JPEG, GIF, BMP, ICO, SVG sowie Pixel-Dateien (.pxm, .json, .txt, .csv, .hex)
              </div>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-sm bg-[#7f1d1d]/40 border border-[#ef4444]/60 text-[#fca5a5] text-[11px]">
                {errorMsg}
              </div>
            )}

            {source && (
              <>
                {/* Auto-detection banner */}
                {source.detection.isUpscaledPixelArt && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-sm bg-[#0e7490]/20 border border-[#22d3ee]/50 text-[#a5f3fc] text-[11px]">
                    <span>
                      Internes Pixel-Raster erkannt:{' '}
                      <strong className="font-mono-tabular">
                        {source.detection.detectedGridW} × {source.detection.detectedGridH}
                      </strong>{' '}
                      (Blockgröße ca. {source.detection.blockSize} px)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setKeepMaskSize(false);
                        setTargetW(source.detection.detectedGridW);
                        setTargetH(source.detection.detectedGridH);
                        setSampleMode('nearest');
                      }}
                      className="px-2 py-0.5 rounded-sm bg-[#0891b2] hover:bg-[#06b6d4] text-white text-[10px] font-medium cursor-pointer shrink-0"
                    >
                      Übernehmen
                    </button>
                  </div>
                )}

                {/* Live square-pixel preview */}
                <canvas
                  ref={previewCanvasRef}
                  width={500}
                  height={200}
                  className="w-full h-[190px] rounded-sm border border-[#3a3a44] bg-[#141416]"
                />

                {/* Destination switch */}
                {targetLayer && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDestination('replace')}
                        className={`py-1.5 px-2 text-[11px] rounded-sm border cursor-pointer truncate ${
                          destination === 'replace'
                            ? 'bg-[#3b82f6]/25 border-[#3b82f6] text-white'
                            : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
                        }`}
                      >
                        In „{targetLayer.name}“ laden
                      </button>
                      <button
                        type="button"
                        onClick={() => setDestination('new')}
                        className={`py-1.5 px-2 text-[11px] rounded-sm border cursor-pointer ${
                          destination === 'new'
                            ? 'bg-[#3b82f6]/25 border-[#3b82f6] text-white'
                            : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
                        }`}
                      >
                        Neue Pixelmaske-Ebene
                      </button>
                    </div>
                    {destination === 'replace' && targetLayer.pixelMask && (
                      <label className="flex items-center gap-1.5 text-[11px] text-[#d4d4d8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={keepMaskSize}
                          onChange={(e) => setKeepMaskSize(e.target.checked)}
                          className="accent-[#3b82f6]"
                        />
                        <span>
                          Aktuelle Maskengröße beibehalten ({targetLayer.pixelMask.gridWidth} ×{' '}
                          {targetLayer.pixelMask.gridHeight} px)
                        </span>
                      </label>
                    )}
                  </div>
                )}

                {destination === 'new' && (
                  <label className="block space-y-1">
                    <span className="text-[10px] text-[#a1a1aa]">Ebenenname</span>
                    <input
                      type="text"
                      value={layerName}
                      onChange={(e) => setLayerName(e.target.value)}
                      className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2.5 py-1.5 text-[#ececef] outline-none focus:border-[#3b82f6]"
                    />
                  </label>
                )}

                {/* Target Grid Dimensions */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#a1a1aa]">Ziel-Raster (Pixel)</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setKeepMaskSize(false);
                          setTargetW(Math.min(2048, source.sourceWidth));
                          setTargetH(Math.min(2048, source.sourceHeight));
                        }}
                        className="px-1.5 py-0.5 text-[10px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#d4d4d8] cursor-pointer"
                      >
                        Original
                      </button>
                      {QUICK_SIZES.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => {
                            setKeepMaskSize(false);
                            setTargetW(sz);
                            setTargetH(
                              lockAspect && source.sourceWidth > 0
                                ? Math.max(
                                    1,
                                    Math.min(
                                      2048,
                                      Math.round((sz * source.sourceHeight) / source.sourceWidth)
                                    )
                                  )
                                : sz
                            );
                          }}
                          className="px-1.5 py-0.5 text-[10px] font-mono-tabular bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#d4d4d8] cursor-pointer"
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-end gap-2">
                    <label className="flex-1 space-y-0.5">
                      <span className="text-[10px] text-[#71717a]">Breite (px)</span>
                      <input
                        type="number"
                        min={1}
                        max={2048}
                        disabled={destination === 'replace' && keepMaskSize}
                        value={destination === 'replace' && keepMaskSize ? effectiveW : widthDraft}
                        onChange={(e) => {
                          setWidthDraft(e.target.value);
                          if (e.target.value === '') return;
                          const parsed = Number(e.target.value);
                          if (!Number.isNaN(parsed) && parsed >= 1) {
                            handleWidthChange(parsed);
                          }
                        }}
                        onBlur={() => {
                          const parsed = Number(widthDraft);
                          const clamped = Math.max(1, Math.min(2048, Math.round(parsed || targetW || 1)));
                          handleWidthChange(clamped);
                          setWidthDraft(String(clamped));
                        }}
                        className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6] disabled:opacity-50"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setLockAspect((v) => !v)}
                      title={lockAspect ? 'Proportionen gesperrt' : 'Proportionen frei'}
                      aria-label={lockAspect ? 'Proportionen entsperren' : 'Proportionen sperren'}
                      className={`p-1.5 rounded-sm border cursor-pointer ${
                        lockAspect
                          ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                          : 'bg-[#2a2a30] border-[#34343c] text-[#71717a]'
                      }`}
                    >
                      {lockAspect ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                    <label className="flex-1 space-y-0.5">
                      <span className="text-[10px] text-[#71717a]">Höhe (px)</span>
                      <input
                        type="number"
                        min={1}
                        max={2048}
                        disabled={destination === 'replace' && keepMaskSize}
                        value={destination === 'replace' && keepMaskSize ? effectiveH : heightDraft}
                        onChange={(e) => {
                          setHeightDraft(e.target.value);
                          if (e.target.value === '') return;
                          const parsed = Number(e.target.value);
                          if (!Number.isNaN(parsed) && parsed >= 1) {
                            handleHeightChange(parsed);
                          }
                        }}
                        onBlur={() => {
                          const parsed = Number(heightDraft);
                          const clamped = Math.max(1, Math.min(2048, Math.round(parsed || targetH || 1)));
                          handleHeightChange(clamped);
                          setHeightDraft(String(clamped));
                        }}
                        className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6] disabled:opacity-50"
                      />
                    </label>
                  </div>
                </div>

                {/* Sampling & Palette */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <span className="text-[10px] text-[#a1a1aa] block">Abtastung</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'nearest', label: 'Pixel-Mitte' },
                          { id: 'majority', label: 'Mehrheit' },
                          { id: 'average', label: 'Schnitt' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSampleMode(m.id)}
                          className={`py-1 px-1 text-[10px] rounded-sm border cursor-pointer ${
                            sampleMode === m.id
                              ? 'bg-[#3b82f6]/25 border-[#3b82f6] text-white'
                              : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#d4d4d8] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={snapPalette25}
                        onChange={(e) => setSnapPalette25(e.target.checked)}
                        className="accent-[#3b82f6]"
                      />
                      <span>Auf 25 Schnellfarben begrenzen</span>
                    </label>
                  </div>
                </div>
              </>
            )}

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
                disabled={!source || loading}
                className="px-4 py-1.5 text-[12px] font-medium bg-[#3b82f6] hover:bg-[#2563eb] rounded-sm text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Importieren
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
