import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { WebGLCompositor } from '../../core/engine/WebGLCompositor';
import { sharedTextureManager } from '../../core/engine/TextureManager';
import { interpolateCatmullRom, type StrokeSample } from '../../core/math/Spline';
import { TOOL_BY_ID } from '../../core/tools/toolRegistry';
import { useDocumentStore } from '../../store/documentStore';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';
import { Rulers } from './Rulers';
import type { HistogramData } from '../../core/workers/histogramWorker';

function stampBrushDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  hardness: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
  erase: boolean
): void {
  const rad = Math.max(0.5, radius);
  ctx.save();
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';

  if (hardness >= 98 || rad <= 1.5) {
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const inner = Math.max(0, Math.min(0.99, hardness / 100)) * rad;
    const grad = ctx.createRadialGradient(x, y, inner, x, y, rad);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const Viewport: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compositorRef = useRef<WebGLCompositor | null>(null);
  const workerRef = useRef<Worker | null>(null);

  const documents = useDocumentStore((s) => s.documents);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const renderNonce = useDocumentStore((s) => s.renderNonce);
  const setActiveDocument = useDocumentStore((s) => s.setActiveDocument);
  const closeDocument = useDocumentStore((s) => s.closeDocument);
  const moveLayerPosition = useDocumentStore((s) => s.moveLayerPosition);
  const commitRasterStroke = useDocumentStore((s) => s.commitRasterStroke);
  const addGuide = useDocumentStore((s) => s.addGuide);

  const activeTool = useToolStore((s) => s.activeTool);
  const brush = useToolStore((s) => s.brush);
  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const setForegroundColor = useToolStore((s) => s.setForegroundColor);

  const viewport = useUIStore((s) => s.viewport);
  const showRulers = useUIStore((s) => s.showRulers);
  const showGuides = useUIStore((s) => s.showGuides);
  const setViewport = useUIStore((s) => s.setViewport);
  const setViewportSize = useUIStore((s) => s.setViewportSize);
  const zoomByFactor = useUIStore((s) => s.zoomByFactor);
  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const setCursorSample = useUIStore((s) => s.setCursorSample);
  const setHistogram = useUIStore((s) => s.setHistogram);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const setWebglActive = useUIStore((s) => s.setWebglActive);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);

  const [spacePressed, setSpacePressed] = useState(false);
  const [cursorOverlay, setCursorOverlay] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  const activeDoc = documents.find((d) => d.id === activeDocumentId);

  // Active interaction refs
  const interactionRef = useRef<{
    mode: 'none' | 'pan' | 'brush' | 'move-layer';
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    layerId?: string;
    beforeImage?: ImageData | null;
    moveAccumX: number;
    moveAccumY: number;
    samples: StrokeSample[];
    lastStampPos: { x: number; y: number } | null;
  }>({
    mode: 'none',
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanY: 0,
    moveAccumX: 0,
    moveAccumY: 0,
    samples: [],
    lastStampPos: null,
  });

  // Initialize Histogram Web Worker
  useEffect(() => {
    const worker = new Worker(new URL('../../core/workers/histogramWorker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (ev: MessageEvent<HistogramData>) => {
      const data = ev.data;
      setHistogram({
        r: Array.from(data.r),
        g: Array.from(data.g),
        b: Array.from(data.b),
        luma: Array.from(data.luma),
        pixelCount: data.pixelCount,
      });
    };
    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [setHistogram]);

  // Initialize WebGL2 Compositor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const compositor = new WebGLCompositor(canvas, sharedTextureManager, (pixels) => {
      const worker = workerRef.current;
      if (!worker) return;
      // Transfer copy buffer cleanly to worker
      const copy = new Uint8ClampedArray(pixels);
      worker.postMessage({ pixels: copy }, [copy.buffer]);
    });
    compositorRef.current = compositor;
    setWebglActive(compositor.isWebGL2Active());

    return () => {
      compositor.dispose();
      compositorRef.current = null;
    };
  }, [setWebglActive]);

  // Observe container dimensions
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      setViewportSize(rect.width, rect.height);
      compositorRef.current?.resizeCanvas(rect.width, rect.height, dpr);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [setViewportSize]);

  // Fit initial document once mounted
  useEffect(() => {
    if (activeDoc) {
      const timer = setTimeout(() => {
        fitToScreen(activeDoc.width, activeDoc.height);
      }, 40);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [activeDocumentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Push document & viewport state to compositor
  useEffect(() => {
    compositorRef.current?.updateState(activeDoc ?? null, viewport);
  }, [activeDoc, viewport, renderNonce]);

  // Spacebar temporary Pan mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const screenToDoc = useCallback(
    (clientX: number, clientY: number): { x: number; y: number; cssX: number; cssY: number } => {
      const container = containerRef.current;
      if (!container || !activeDoc) return { x: 0, y: 0, cssX: 0, cssY: 0 };
      const rect = container.getBoundingClientRect();
      const cssX = clientX - rect.left;
      const cssY = clientY - rect.top;
      const docLeft = rect.width * 0.5 + viewport.panX - (activeDoc.width * viewport.zoom) * 0.5;
      const docTop = rect.height * 0.5 + viewport.panY - (activeDoc.height * viewport.zoom) * 0.5;
      return {
        x: (cssX - docLeft) / viewport.zoom,
        y: (cssY - docTop) / viewport.zoom,
        cssX,
        cssY,
      };
    },
    [activeDoc, viewport]
  );

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const cssX = e.clientX - rect.left;
    const cssY = e.clientY - rect.top;

    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomByFactor(factor, cssX, cssY);
    }
  };

  const paintBetween = (
    ctx: CanvasRenderingContext2D,
    from: StrokeSample,
    to: StrokeSample,
    erase: boolean
  ) => {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const baseRadius = brush.size * 0.5;
    const stepPx = Math.max(1, (brush.size * brush.spacing) / 100);
    const steps = Math.max(1, Math.ceil(dist / stepPx));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const p = from.pressure + (to.pressure - from.pressure) * t;
      const radius = brush.pressureSize ? Math.max(0.5, baseRadius * (0.25 + 0.75 * p)) : baseRadius;
      const alpha = (brush.opacity / 100) * (brush.pressureOpacity ? p : 1) * (erase ? 1 : 0.85);

      stampBrushDab(
        ctx,
        x,
        y,
        radius,
        brush.hardness,
        foregroundColor.r,
        foregroundColor.g,
        foregroundColor.b,
        alpha,
        erase
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeDoc) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = screenToDoc(e.clientX, e.clientY);

    // Spacebar or Middle mouse or Hand tool => Pan
    if (spacePressed || e.button === 1 || activeTool === 'hand') {
      interactionRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: viewport.panX,
        startPanY: viewport.panY,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lastStampPos: null,
      };
      return;
    }

    if (activeTool === 'zoom') {
      zoomByFactor(e.altKey ? 0.8 : 1.25, coords.cssX, coords.cssY);
      return;
    }

    if (activeTool === 'eyedropper') {
      const sampled = compositorRef.current?.sampleCompositePixel(coords.x, coords.y);
      if (sampled) {
        setForegroundColor({
          r: sampled[0],
          g: sampled[1],
          b: sampled[2],
          a: Number((sampled[3] / 255).toFixed(2)),
        });
        setStatusNotification(`Farbe aufgenommen: RGB(${sampled[0]}, ${sampled[1]}, ${sampled[2]})`);
      }
      return;
    }

    if (activeTool === 'move' && activeDoc.activeLayerId) {
      interactionRef.current = {
        mode: 'move-layer',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: 0,
        startPanY: 0,
        layerId: activeDoc.activeLayerId,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lastStampPos: null,
      };
      return;
    }

    // Brush / Eraser painting on active raster layer
    if ((activeTool === 'brush' || activeTool === 'eraser') && activeDoc.activeLayerId) {
      const layer = activeDoc.layers.find((l) => l.id === activeDoc.activeLayerId);
      if (!layer || layer.type !== 'raster' || layer.locked.all || layer.locked.imagePixels) {
        setStatusNotification('Aktive Ebene ist gesperrt oder keine Rasterebene.');
        return;
      }

      const surface = sharedTextureManager.ensureSurface(layer.id, activeDoc.width, activeDoc.height);
      const beforeImage = sharedTextureManager.cloneSurfaceData(layer.id);
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1;
      const localX = coords.x - layer.transform.x;
      const localY = coords.y - layer.transform.y;
      const sample: StrokeSample = { x: localX, y: localY, pressure };

      const erase = activeTool === 'eraser';
      paintBetween(surface.ctx, sample, sample, erase);
      sharedTextureManager.markDirty(layer.id);
      compositorRef.current?.requestRender();

      interactionRef.current = {
        mode: 'brush',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: 0,
        startPanY: 0,
        layerId: layer.id,
        beforeImage,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [sample],
        lastStampPos: { x: localX, y: localY },
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = screenToDoc(e.clientX, e.clientY);
    setCursorOverlay({ x: coords.cssX, y: coords.cssY, visible: true });

    if (activeDoc) {
      const inside =
        coords.x >= 0 && coords.y >= 0 && coords.x < activeDoc.width && coords.y < activeDoc.height;
      const rgba = inside ? compositorRef.current?.sampleCompositePixel(coords.x, coords.y) ?? null : null;
      setCursorSample({
        x: Math.floor(coords.x),
        y: Math.floor(coords.y),
        inside,
        rgba,
      });
    }

    const inter = interactionRef.current;
    if (inter.mode === 'pan') {
      const dx = e.clientX - inter.startClientX;
      const dy = e.clientY - inter.startClientY;
      setViewport({ panX: inter.startPanX + dx, panY: inter.startPanY + dy });
      return;
    }

    if (inter.mode === 'move-layer' && inter.layerId) {
      const dxDoc = (e.clientX - inter.startClientX) / viewport.zoom;
      const dyDoc = (e.clientY - inter.startClientY) / viewport.zoom;
      const stepX = dxDoc - inter.moveAccumX;
      const stepY = dyDoc - inter.moveAccumY;
      inter.moveAccumX = dxDoc;
      inter.moveAccumY = dyDoc;
      moveLayerPosition(inter.layerId, stepX, stepY, false);
      return;
    }

    if (inter.mode === 'brush' && inter.layerId && activeDoc) {
      const layer = activeDoc.layers.find((l) => l.id === inter.layerId);
      const surface = sharedTextureManager.getSurface(inter.layerId);
      if (!layer || !surface) return;

      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1;
      const next: StrokeSample = {
        x: coords.x - layer.transform.x,
        y: coords.y - layer.transform.y,
        pressure,
      };

      const samples = inter.samples;
      const prev = samples[samples.length - 1] ?? next;
      const erase = activeTool === 'eraser';

      if (brush.smoothing > 15 && samples.length >= 3) {
        const p0 = samples[samples.length - 3]!;
        const p1 = samples[samples.length - 2]!;
        const p2 = samples[samples.length - 1]!;
        const p3 = next;
        let last = p1;
        for (let t = 0.25; t <= 1; t += 0.25) {
          const pt = interpolateCatmullRom(p0, p1, p2, p3, t);
          paintBetween(surface.ctx, last, pt, erase);
          last = pt;
        }
        paintBetween(surface.ctx, p2, next, erase);
      } else {
        paintBetween(surface.ctx, prev, next, erase);
      }

      samples.push(next);
      sharedTextureManager.markDirty(inter.layerId);
      compositorRef.current?.requestRender();
    }
  };

  const handlePointerUp = () => {
    const inter = interactionRef.current;
    if (inter.mode === 'brush' && inter.layerId && inter.beforeImage) {
      const afterImage = sharedTextureManager.cloneSurfaceData(inter.layerId);
      if (afterImage) {
        const label = activeTool === 'eraser' ? 'Radiergummi' : 'Pinselstrich';
        commitRasterStroke(inter.layerId, label, activeTool, inter.beforeImage, afterImage);
      }
    } else if (inter.mode === 'move-layer' && inter.layerId && (Math.abs(inter.moveAccumX) > 0.5 || Math.abs(inter.moveAccumY) > 0.5)) {
      // Revert non-recorded delta and commit single crisp Undo command
      moveLayerPosition(inter.layerId, -inter.moveAccumX, -inter.moveAccumY, false);
      moveLayerPosition(inter.layerId, inter.moveAccumX, inter.moveAccumY, true);
    }

    interactionRef.current.mode = 'none';
    interactionRef.current.beforeImage = null;
    interactionRef.current.samples = [];
  };

  const isBrushCursor =
    !spacePressed &&
    (activeTool === 'brush' ||
      activeTool === 'eraser' ||
      activeTool === 'healing' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'smudge' ||
      activeTool === 'dodge');

  const cursorCss = spacePressed
    ? 'grab'
    : TOOL_BY_ID[activeTool].cursor;

  const docLeftScreen = activeDoc
    ? useUIStore.getState().viewportSize.width * 0.5 +
      viewport.panX -
      (activeDoc.width * viewport.zoom) * 0.5
    : 0;
  const docTopScreen = activeDoc
    ? useUIStore.getState().viewportSize.height * 0.5 +
      viewport.panY -
      (activeDoc.height * viewport.zoom) * 0.5
    : 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#141416]">
      {/* Tabbed Document Bar */}
      <div className="h-8 bg-[#1b1b1f] border-b border-[#34343c] px-2 flex items-center gap-1 overflow-x-auto shrink-0">
        {documents.map((doc) => {
          const active = doc.id === activeDocumentId;
          return (
            <div
              key={doc.id}
              onClick={() => setActiveDocument(doc.id)}
              className={`group flex items-center gap-2 px-2.5 py-1 rounded-t-sm text-[11px] border-t border-x cursor-pointer shrink-0 transition-colors ${
                active
                  ? 'bg-[#25252b] border-[#3a3a44] text-white font-medium'
                  : 'bg-[#1b1b1f] border-transparent text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#212126]'
              }`}
            >
              <span className="truncate max-w-[160px]">{doc.name}</span>
              <span className="font-mono-tabular text-[10px] text-[#71717a]">
                @ {Math.round(viewport.zoom * 100)}%
              </span>
              {doc.dirty && <span className="text-[#60a5fa]" title="Ungespeicherte Änderungen">*</span>}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeDocument(doc.id);
                }}
                aria-label={`${doc.name} schließen`}
                className="p-0.5 rounded-sm text-[#71717a] hover:text-white hover:bg-[#34343c] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setActiveModal('new-document')}
          title="Neues Dokument (Strg+N)"
          className="p-1 text-[#a1a1aa] hover:text-white hover:bg-[#27272c] rounded-sm cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Canvas + Rulers Container */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerLeave={() => setCursorOverlay((c) => ({ ...c, visible: false }))}
        className="relative flex-1 overflow-hidden bg-[#141416]"
      >
        {showRulers && activeDoc && (
          <Rulers
            docWidth={activeDoc.width}
            docHeight={activeDoc.height}
            onCreateGuide={(axis, pos) => addGuide(axis, pos)}
          />
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ cursor: cursorCss }}
          className="w-full h-full block touch-none"
        />

        {/* Guides Overlay */}
        {showGuides && activeDoc && activeDoc.guides.length > 0 && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
            {activeDoc.guides.map((g) =>
              g.axis === 'x' ? (
                <div
                  key={g.id}
                  style={{ left: `${docLeftScreen + g.position * viewport.zoom}px` }}
                  className="absolute top-0 bottom-0 w-px bg-[#22d3ee]/80"
                />
              ) : (
                <div
                  key={g.id}
                  style={{ top: `${docTopScreen + g.position * viewport.zoom}px` }}
                  className="absolute left-0 right-0 h-px bg-[#22d3ee]/80"
                />
              )
            )}
          </div>
        )}

        {/* Dynamic Brush / Eraser Cursor Ring */}
        {isBrushCursor && cursorOverlay.visible && (
          <div
            style={{
              width: `${Math.max(4, brush.size * viewport.zoom)}px`,
              height: `${Math.max(4, brush.size * viewport.zoom)}px`,
              transform: `translate3d(${cursorOverlay.x}px, ${cursorOverlay.y}px, 0) translate(-50%, -50%)`,
            }}
            className="pointer-events-none absolute top-0 left-0 rounded-full border border-white/80 shadow-[0_0_0_1px_rgba(0,0,0,0.6)] z-10"
          />
        )}
      </div>
    </div>
  );
};
