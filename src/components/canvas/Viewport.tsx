import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { WebGLCompositor } from '../../core/engine/WebGLCompositor';
import { sharedTextureManager } from '../../core/engine/TextureManager';
import {
  applyCloneDab,
  applyDodgeDab,
  applyHealingDab,
  applySelectionClip,
  applySmudgeDab,
  drawCalligraphySegment,
  floodFillSurface,
  isPointInSelection,
  magicWandSelect,
} from '../../core/engine/rasterOps';
import { stampTextureDab } from '../../core/engine/texturePatterns';
import {
  SHAPE_LABELS,
  buildShapePoints,
  buildVectorShapeObject,
  getVectorObjectBounds,
  hitTestVectorObject,
} from '../../core/engine/vectorRenderer';
import {
  drawPixelLine,
  getPixelMaskDocRect,
  rasterizePixelShape,
  stampPixelBrushCell,
} from '../../core/engine/pixelMaskOps';
import { rgbaToHex } from '../../core/math/color';
import { interpolateCatmullRom, type StrokeSample } from '../../core/math/Spline';
import {
  TOOL_BY_ID,
  isFreeformPolygonTool,
  isShapeDragTool,
  shapeToolToKind,
} from '../../core/tools/toolRegistry';
import { useDocumentStore } from '../../store/documentStore';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';
import { Rulers } from './Rulers';
import type { HistogramData } from '../../core/workers/histogramWorker';
import type { SelectionState, VectorObject, VectorPoint, VectorShapeKind } from '../../types';

function shiftSelectionState(
  sel: SelectionState,
  dx: number,
  dy: number,
  shiftMaskData = false
): SelectionState {
  const next: SelectionState = {
    ...sel,
    x: Math.round(sel.x + dx),
    y: Math.round(sel.y + dy),
    points: sel.points
      ? sel.points.map((p) => ({ x: p.x + dx, y: p.y + dy }))
      : undefined,
  };
  if (shiftMaskData && sel.shape === 'mask' && sel.maskData && sel.maskWidth && sel.maskHeight) {
    const w = sel.maskWidth;
    const h = sel.maskHeight;
    const out = new Uint8Array(w * h);
    const ox = Math.round(dx);
    const oy = Math.round(dy);
    for (let y = 0; y < h; y++) {
      const ny = y + oy;
      if (ny < 0 || ny >= h) continue;
      for (let x = 0; x < w; x++) {
        const val = sel.maskData[y * w + x] ?? 0;
        if (val === 0) continue;
        const nx = x + ox;
        if (nx >= 0 && nx < w) {
          out[ny * w + nx] = val;
        }
      }
    }
    next.maskData = out;
  }
  return next;
}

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
  erase: boolean,
  selection: SelectionState | null
): void {
  const rad = Math.max(0.5, radius);
  ctx.save();
  if (selection) {
    applySelectionClip(ctx, selection);
  }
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

function makeVectorId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `vec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const Viewport: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compositorRef = useRef<WebGLCompositor | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const autoFitRef = useRef<boolean>(true);

  const documents = useDocumentStore((s) => s.documents);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const renderNonce = useDocumentStore((s) => s.renderNonce);
  const setActiveDocument = useDocumentStore((s) => s.setActiveDocument);
  const closeDocument = useDocumentStore((s) => s.closeDocument);
  const setActiveLayer = useDocumentStore((s) => s.setActiveLayer);
  const moveLayerPosition = useDocumentStore((s) => s.moveLayerPosition);
  const commitRasterStroke = useDocumentStore((s) => s.commitRasterStroke);
  const addVectorLayer = useDocumentStore((s) => s.addVectorLayer);
  const selectVectorObject = useDocumentStore((s) => s.selectVectorObject);
  const addVectorObject = useDocumentStore((s) => s.addVectorObject);
  const updateVectorObjectLive = useDocumentStore((s) => s.updateVectorObjectLive);
  const commitVectorObjectsChange = useDocumentStore((s) => s.commitVectorObjectsChange);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const clearSelection = useDocumentStore((s) => s.clearSelection);
  const invertSelection = useDocumentStore((s) => s.invertSelection);
  const fillSelection = useDocumentStore((s) => s.fillSelection);
  const copySelectionToNewLayer = useDocumentStore((s) => s.copySelectionToNewLayer);
  const deleteSelectionPixels = useDocumentStore((s) => s.deleteSelectionPixels);
  const cropDocument = useDocumentStore((s) => s.cropDocument);
  const addGuide = useDocumentStore((s) => s.addGuide);

  const activeTool = useToolStore((s) => s.activeTool);
  const brush = useToolStore((s) => s.brush);
  const calligraphy = useToolStore((s) => s.calligraphy);
  const textureStamp = useToolStore((s) => s.textureStamp);
  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const backgroundColor = useToolStore((s) => s.backgroundColor);
  const moveAutoSelect = useToolStore((s) => s.moveAutoSelect);
  const moveShowTransformControls = useToolStore((s) => s.moveShowTransformControls);
  const tolerance = useToolStore((s) => s.tolerance);
  const shapeKind = useToolStore((s) => s.shapeKind);
  const shapeStrokeWidth = useToolStore((s) => s.shapeStrokeWidth);
  const shapeCornerRadius = useToolStore((s) => s.shapeCornerRadius);
  const gradientKind = useToolStore((s) => s.gradientKind);
  const textFontFamily = useToolStore((s) => s.textFontFamily);
  const textFontSize = useToolStore((s) => s.textFontSize);
  const cloneSource = useToolStore((s) => s.cloneSource);
  const setForegroundColor = useToolStore((s) => s.setForegroundColor);
  const setBackgroundColor = useToolStore((s) => s.setBackgroundColor);
  const setCloneSource = useToolStore((s) => s.setCloneSource);
  const quickMaskMode = useToolStore((s) => s.quickMaskMode);
  const pixelMaskBrushSize = useToolStore((s) => s.pixelMaskBrushSize);
  const pixelMaskErase = useToolStore((s) => s.pixelMaskErase);
  const pixelMaskShapeFilled = useToolStore((s) => s.pixelMaskShapeFilled);
  const addRecentColor = useToolStore((s) => s.addRecentColor);

  const viewport = useUIStore((s) => s.viewport);
  const viewportSize = useUIStore((s) => s.viewportSize);
  const showRulers = useUIStore((s) => s.showRulers);
  const showGuides = useUIStore((s) => s.showGuides);
  const snapToGuides = useUIStore((s) => s.snapToGuides);
  const showPixelGrid = useUIStore((s) => s.showPixelGrid);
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

  // Live overlay states for selection drag, shape drag, crop, gradient line, pen path, inline text
  const [dragBox, setDragBox] = useState<{
    kind: 'marquee-rect' | 'marquee-ellipse' | 'crop' | 'shape';
    x: number;
    y: number;
    w: number;
    h: number;
    x0?: number;
    y0?: number;
    x1?: number;
    y1?: number;
    shapeKind?: VectorShapeKind;
  } | null>(null);
  const [lassoPreview, setLassoPreview] = useState<Array<{ x: number; y: number }>>([]);
  const [gradientLine, setGradientLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [penPoints, setPenPoints] = useState<VectorPoint[]>([]);
  const [textDraft, setTextDraft] = useState<{ docX: number; docY: number; value: string } | null>(null);
  const [pixelShapeDrag, setPixelShapeDrag] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);

  const activeDoc = documents.find((d) => d.id === activeDocumentId);
  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;
  const isPixelMask = activeLayer?.type === 'pixel-mask' && Boolean(activeLayer.pixelMask);
  const pixelMaskMeta = isPixelMask && activeLayer?.pixelMask ? activeLayer.pixelMask : null;

  const [isDraggingSelection, setIsDraggingSelection] = useState(false);

  const interactionRef = useRef<{
    mode:
      | 'none'
      | 'pan'
      | 'brush'
      | 'calligraphy'
      | 'texture-stamp'
      | 'pixel-brush'
      | 'pixel-shape'
      | 'retouch'
      | 'move-layer'
      | 'move-vector'
      | 'resize-vector'
      | 'move-selection'
      | 'move-selection-pixels'
      | 'marquee'
      | 'lasso'
      | 'crop'
      | 'gradient'
      | 'shape';
    startClientX: number;
    startClientY: number;
    startDocX: number;
    startDocY: number;
    startPanX: number;
    startPanY: number;
    layerId?: string;
    vectorObjId?: string;
    resizeHandle?: string;
    beforeVectorObjects?: VectorObject[];
    beforeSelectedVectorId?: string | null;
    origVecBounds?: { x: number; y: number; width: number; height: number };
    beforeImage?: ImageData | null;
    origSelection?: SelectionState | null;
    cutBaseCanvas?: HTMLCanvasElement | null;
    floatingCanvas?: HTMLCanvasElement | null;
    moveAccumX: number;
    moveAccumY: number;
    samples: StrokeSample[];
    lassoPts: Array<{ x: number; y: number }>;
    cloneStartDst?: { x: number; y: number };
    lastDocPt?: { x: number; y: number };
    pixelMaskStart?: { gx: number; gy: number };
  }>({
    mode: 'none',
    startClientX: 0,
    startClientY: 0,
    startDocX: 0,
    startDocY: 0,
    startPanX: 0,
    startPanY: 0,
    moveAccumX: 0,
    moveAccumY: 0,
    samples: [],
    lassoPts: [],
  });

  // Histogram Web Worker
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

  // WebGL2 Compositor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const compositor = new WebGLCompositor(canvas, sharedTextureManager, (pixels) => {
      const worker = workerRef.current;
      if (!worker) return;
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

  // Container resize observer — automatically fills screen while auto-fit is active
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      setViewportSize(rect.width, rect.height);
      compositorRef.current?.resizeCanvas(rect.width, rect.height, dpr);
      if (autoFitRef.current && rect.width > 0 && rect.height > 0) {
        const docState = useDocumentStore.getState();
        const doc = docState.documents.find((d) => d.id === docState.activeDocumentId);
        if (doc) {
          fitToScreen(doc.width, doc.height);
        }
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [setViewportSize, fitToScreen]);

  // Fit active document when switched or rulers toggled while auto-fitting
  useEffect(() => {
    autoFitRef.current = true;
    if (activeDoc) {
      const timer = setTimeout(() => {
        fitToScreen(activeDoc.width, activeDoc.height);
      }, 20);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [activeDocumentId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (autoFitRef.current && activeDoc) {
      fitToScreen(activeDoc.width, activeDoc.height);
    }
  }, [showRulers]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync compositor state
  useEffect(() => {
    compositorRef.current?.updateState(activeDoc ?? null, viewport);
  }, [activeDoc, viewport, renderNonce]);

  // Freeform Polygon completion with Enter / Cancel with Escape
  const commitPenPath = useCallback(() => {
    if (!activeDoc || penPoints.length < 2) {
      setPenPoints([]);
      return;
    }
    let targetLayerId = activeDoc.activeLayerId;
    const currLayer = activeDoc.layers.find((l) => l.id === targetLayerId);
    if (!currLayer || (currLayer.type !== 'vector' && currLayer.type !== 'shape')) {
      targetLayerId = addVectorLayer('Vektor-Polygon');
    }
    if (!targetLayerId) return;

    const xs = penPoints.map((p) => p.x);
    const ys = penPoints.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);

    const obj: VectorObject = {
      id: makeVectorId(),
      name: 'Polygon',
      kind: 'polygon',
      x: minX,
      y: minY,
      width: Math.max(4, maxX - minX),
      height: Math.max(4, maxY - minY),
      rotationDeg: 0,
      fill: rgbaToHex(foregroundColor),
      stroke: shapeStrokeWidth > 0 ? rgbaToHex(backgroundColor) : null,
      strokeWidth: shapeStrokeWidth,
      opacity: 1,
      cornerRadius: 0,
      points: penPoints,
      closed: true,
    };
    addVectorObject(targetLayerId, obj, 'Polygon erstellen');
    setPenPoints([]);
  }, [activeDoc, penPoints, addVectorLayer, addVectorObject, foregroundColor, backgroundColor, shapeStrokeWidth]);

  useEffect(() => {
    if (!isFreeformPolygonTool(activeTool) && penPoints.length > 0) {
      setPenPoints([]);
    }
  }, [activeTool, penPoints.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        setSpacePressed(true);
      }
      if (e.key === 'Enter' && isFreeformPolygonTool(activeTool) && penPoints.length >= 2) {
        e.preventDefault();
        commitPenPath();
      }
      if (e.key === 'Escape' && penPoints.length > 0) {
        setPenPoints([]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeTool, penPoints.length, commitPenPath]);

  const docLeftScreen = activeDoc
    ? viewportSize.width * 0.5 + viewport.panX - (activeDoc.width * viewport.zoom) * 0.5
    : 0;
  const docTopScreen = activeDoc
    ? viewportSize.height * 0.5 + viewport.panY - (activeDoc.height * viewport.zoom) * 0.5
    : 0;

  const screenToDoc = useCallback(
    (clientX: number, clientY: number): { x: number; y: number; cssX: number; cssY: number } => {
      const container = containerRef.current;
      if (!container || !activeDoc) return { x: 0, y: 0, cssX: 0, cssY: 0 };
      const rect = container.getBoundingClientRect();
      const cssX = clientX - rect.left;
      const cssY = clientY - rect.top;
      return {
        x: (cssX - docLeftScreen) / viewport.zoom,
        y: (cssY - docTopScreen) / viewport.zoom,
        cssX,
        cssY,
      };
    },
    [activeDoc, viewport.zoom, docLeftScreen, docTopScreen]
  );

  const docToMaskCell = useCallback(
    (docX: number, docY: number, gw: number, gh: number): { gx: number; gy: number } => {
      if (!activeDoc || activeDoc.width <= 0 || activeDoc.height <= 0) return { gx: 0, gy: 0 };
      const rect = getPixelMaskDocRect(activeDoc.width, activeDoc.height, gw, gh);
      const offX = activeLayer ? activeLayer.transform.x : 0;
      const offY = activeLayer ? activeLayer.transform.y : 0;
      return {
        gx: (docX - (rect.x + offX)) / rect.cellSize,
        gy: (docY - (rect.y + offY)) / rect.cellSize,
      };
    },
    [activeDoc, activeLayer]
  );

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const cssX = e.clientX - rect.left;
    const cssY = e.clientY - rect.top;
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      autoFitRef.current = false;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomByFactor(factor, cssX, cssY);
    }
  };

  const paintBetween = (
    ctx: CanvasRenderingContext2D,
    from: StrokeSample,
    to: StrokeSample,
    erase: boolean,
    selection: SelectionState | null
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
        erase,
        selection
      );
    }
  };

  const getActiveRasterLayer = () => {
    if (!activeDoc || !activeDoc.activeLayerId) return null;
    const layer = activeDoc.layers.find((l) => l.id === activeDoc.activeLayerId);
    if (!layer || layer.type !== 'raster') {
      setStatusNotification('Aktive Ebene ist keine Malebene (Raster). Bitte Malebene wählen.');
      return null;
    }
    if (layer.locked.all || layer.locked.imagePixels) {
      setStatusNotification('Aktive Malebene ist gesperrt.');
      return null;
    }
    return layer;
  };

  const ensureActiveVectorLayerId = (): string | null => {
    if (!activeDoc) return null;
    const curr = activeDoc.layers.find((l) => l.id === activeDoc.activeLayerId);
    if (curr && (curr.type === 'vector' || curr.type === 'shape' || curr.type === 'text')) {
      return curr.id;
    }
    return addVectorLayer();
  };

  // Helper: locate clicked vector object across visible vector layers (top-to-bottom)
  const findVectorObjectAt = (docX: number, docY: number): { layerId: string; obj: VectorObject } | null => {
    if (!activeDoc) return null;
    const layersToCheck = moveAutoSelect
      ? [...activeDoc.layers].reverse()
      : activeDoc.layers.filter((l) => l.id === activeDoc.activeLayerId);

    for (const layer of layersToCheck) {
      if (!layer.visible) continue;
      if (layer.type !== 'vector' && layer.type !== 'text' && layer.type !== 'shape') continue;
      const objs = layer.vectorObjects ?? [];
      for (let i = objs.length - 1; i >= 0; i--) {
        const obj = objs[i]!;
        if (hitTestVectorObject(obj, docX - layer.transform.x, docY - layer.transform.y)) {
          return { layerId: layer.id, obj };
        }
      }
    }
    return null;
  };

  // Helper: find a visible non-background raster layer with opaque pixels at (docX, docY)
  const findRasterLayerWithPixelAt = (docX: number, docY: number) => {
    if (!activeDoc) return null;
    const candidates = moveAutoSelect
      ? [...activeDoc.layers].reverse()
      : activeDoc.layers.filter((l) => l.id === activeDoc.activeLayerId);

    for (const layer of candidates) {
      if (!layer.visible || layer.type !== 'raster') continue;
      if (layer.name === 'Hintergrund') continue;
      if (layer.locked.all || layer.locked.position) continue;
      const surf = sharedTextureManager.getSurface(layer.id);
      if (!surf) continue;
      const lx = Math.floor(docX - layer.transform.x);
      const ly = Math.floor(docY - layer.transform.y);
      if (lx < 0 || ly < 0 || lx >= surf.width || ly >= surf.height) continue;
      const alpha = surf.ctx.getImageData(lx, ly, 1, 1).data[3] ?? 0;
      if (alpha > 10) {
        return layer;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeDoc) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = screenToDoc(e.clientX, e.clientY);

    if (spacePressed || e.button === 1 || activeTool === 'hand') {
      interactionRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: viewport.panX,
        startPanY: viewport.panY,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
      };
      return;
    }

    // Pixelmaske layer: only Brush and geometric Shape tools are allowed
    if (isPixelMask && activeLayer && pixelMaskMeta) {
      if (activeTool !== 'brush' && activeTool !== 'shape-rect') {
        setStatusNotification('Auf Pixelmasken sind nur Pinsel und Formwerkzeug verfügbar.');
        return;
      }
      if (activeLayer.locked.all || activeLayer.locked.imagePixels) {
        setStatusNotification('Aktive Pixelmaske ist gesperrt.');
        return;
      }
      const gw = pixelMaskMeta.gridWidth;
      const gh = pixelMaskMeta.gridHeight;
      const { gx, gy } = docToMaskCell(coords.x, coords.y, gw, gh);
      const surface = sharedTextureManager.ensureSurface(activeLayer.id, gw, gh);
      const beforeImage = sharedTextureManager.cloneSurfaceData(activeLayer.id);

      if (activeTool === 'brush') {
        const colorHex = rgbaToHex(foregroundColor);
        stampPixelBrushCell(surface.ctx, gx, gy, pixelMaskBrushSize, colorHex, pixelMaskErase);
        sharedTextureManager.markDirty(activeLayer.id);
        compositorRef.current?.requestRender();
        interactionRef.current = {
          mode: 'pixel-brush',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startDocX: coords.x,
          startDocY: coords.y,
          startPanX: 0,
          startPanY: 0,
          layerId: activeLayer.id,
          beforeImage,
          lastDocPt: { x: gx, y: gy },
          moveAccumX: 0,
          moveAccumY: 0,
          samples: [],
          lassoPts: [],
        };
        return;
      }

      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      setPixelShapeDrag({ x0: ix, y0: iy, x1: ix, y1: iy });
      interactionRef.current = {
        mode: 'pixel-shape',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        layerId: activeLayer.id,
        beforeImage,
        pixelMaskStart: { gx: ix, gy: iy },
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
      };
      return;
    }

    if (activeTool === 'eyedropper') {
      const sampled = compositorRef.current?.sampleCompositePixel(coords.x, coords.y);
      if (sampled) {
        const picked = {
          r: sampled[0],
          g: sampled[1],
          b: sampled[2],
          a: Number((sampled[3] / 255).toFixed(2)),
        };
        if (e.altKey) {
          setBackgroundColor(picked);
          setStatusNotification(`Hintergrundfarbe: RGB(${sampled[0]}, ${sampled[1]}, ${sampled[2]})`);
        } else {
          setForegroundColor(picked);
          setStatusNotification(`Vordergrundfarbe: RGB(${sampled[0]}, ${sampled[1]}, ${sampled[2]})`);
        }
      }
      return;
    }

    if (activeTool === 'move') {
      const hit = findVectorObjectAt(coords.x, coords.y);
      if (hit) {
        const hitLayer = activeDoc.layers.find((l) => l.id === hit.layerId);
        const beforeObjs = structuredClone(hitLayer?.vectorObjects ?? []);
        const beforeSel = activeDoc.selectedVectorObjectId;
        selectVectorObject(hit.layerId, hit.obj.id);
        const b = getVectorObjectBounds(hit.obj);
        interactionRef.current = {
          mode: 'move-vector',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startDocX: coords.x,
          startDocY: coords.y,
          startPanX: 0,
          startPanY: 0,
          layerId: hit.layerId,
          vectorObjId: hit.obj.id,
          beforeVectorObjects: beforeObjs,
          beforeSelectedVectorId: beforeSel,
          origVecBounds: b,
          moveAccumX: 0,
          moveAccumY: 0,
          samples: [],
          lassoPts: [],
        };
        setStatusNotification(`Vektorobjekt ausgewählt: ${hit.obj.name}`);
        return;
      }

      if (activeDoc.selectedVectorObjectId) {
        selectVectorObject(activeDoc.activeLayerId, null);
      }

      // Clicking inside an active selection with Move tool moves the selected pixels (or selection)
      if (activeDoc.selection && isPointInSelection(activeDoc.selection, coords.x, coords.y)) {
        const activeLayer = activeDoc.layers.find((l) => l.id === activeDoc.activeLayerId);
        if (
          activeLayer &&
          activeLayer.type === 'raster' &&
          !activeLayer.locked.all &&
          !activeLayer.locked.position &&
          !activeLayer.locked.imagePixels
        ) {
          const surf = sharedTextureManager.getSurface(activeLayer.id);
          const beforeImg = sharedTextureManager.cloneSurfaceData(activeLayer.id);
          if (surf && beforeImg) {
            const localSel = shiftSelectionState(
              activeDoc.selection,
              -activeLayer.transform.x,
              -activeLayer.transform.y
            );

            const cutBase = document.createElement('canvas');
            cutBase.width = surf.width;
            cutBase.height = surf.height;
            const cutCtx = cutBase.getContext('2d')!;
            cutCtx.drawImage(surf.canvas, 0, 0);

            const floating = document.createElement('canvas');
            floating.width = surf.width;
            floating.height = surf.height;
            const floatCtx = floating.getContext('2d')!;

            if (
              activeDoc.selection.shape === 'mask' &&
              activeDoc.selection.maskData &&
              activeDoc.selection.maskWidth &&
              activeDoc.selection.maskHeight
            ) {
              const mask = activeDoc.selection.maskData;
              const mw = activeDoc.selection.maskWidth;
              const mh = activeDoc.selection.maskHeight;
              const baseImg = cutCtx.getImageData(0, 0, surf.width, surf.height);
              const floatImg = floatCtx.createImageData(surf.width, surf.height);
              const ox = Math.round(activeLayer.transform.x);
              const oy = Math.round(activeLayer.transform.y);
              for (let y = 0; y < surf.height; y++) {
                const my = y + oy;
                if (my < 0 || my >= mh) continue;
                for (let x = 0; x < surf.width; x++) {
                  const mx = x + ox;
                  if (mx < 0 || mx >= mw) continue;
                  if ((mask[my * mw + mx] ?? 0) > 127) {
                    const idx = (y * surf.width + x) * 4;
                    floatImg.data[idx] = baseImg.data[idx]!;
                    floatImg.data[idx + 1] = baseImg.data[idx + 1]!;
                    floatImg.data[idx + 2] = baseImg.data[idx + 2]!;
                    floatImg.data[idx + 3] = baseImg.data[idx + 3]!;
                    baseImg.data[idx + 3] = 0;
                  }
                }
              }
              cutCtx.putImageData(baseImg, 0, 0);
              floatCtx.putImageData(floatImg, 0, 0);
            } else {
              cutCtx.save();
              applySelectionClip(cutCtx, localSel);
              cutCtx.clearRect(0, 0, surf.width, surf.height);
              cutCtx.restore();

              floatCtx.save();
              applySelectionClip(floatCtx, localSel);
              floatCtx.drawImage(surf.canvas, 0, 0);
              floatCtx.restore();
            }

            setIsDraggingSelection(true);
            interactionRef.current = {
              mode: 'move-selection-pixels',
              startClientX: e.clientX,
              startClientY: e.clientY,
              startDocX: coords.x,
              startDocY: coords.y,
              startPanX: 0,
              startPanY: 0,
              layerId: activeLayer.id,
              beforeImage: beforeImg,
              origSelection: structuredClone(activeDoc.selection),
              cutBaseCanvas: cutBase,
              floatingCanvas: floating,
              moveAccumX: 0,
              moveAccumY: 0,
              samples: [],
              lassoPts: [],
            };
            return;
          }
        }

        setIsDraggingSelection(true);
        interactionRef.current = {
          mode: 'move-selection',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startDocX: coords.x,
          startDocY: coords.y,
          startPanX: 0,
          startPanY: 0,
          origSelection: structuredClone(activeDoc.selection),
          moveAccumX: 0,
          moveAccumY: 0,
          samples: [],
          lassoPts: [],
        };
        return;
      }

      // Only move a raster layer if the user actually clicked on painted pixels of a non-background layer
      const hitRaster = findRasterLayerWithPixelAt(coords.x, coords.y);
      if (hitRaster) {
        if (moveAutoSelect && hitRaster.id !== activeDoc.activeLayerId) {
          setActiveLayer(hitRaster.id);
        }
        interactionRef.current = {
          mode: 'move-layer',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startDocX: coords.x,
          startDocY: coords.y,
          startPanX: 0,
          startPanY: 0,
          layerId: hitRaster.id,
          moveAccumX: 0,
          moveAccumY: 0,
          samples: [],
          lassoPts: [],
        };
      }
      // Clicked on empty transparent space or background -> intentionally do nothing
      return;
    }

    if (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') {
      if (!e.shiftKey && !e.altKey && activeDoc.selection && isPointInSelection(activeDoc.selection, coords.x, coords.y)) {
        setIsDraggingSelection(true);
        interactionRef.current = {
          mode: 'move-selection',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startDocX: coords.x,
          startDocY: coords.y,
          startPanX: 0,
          startPanY: 0,
          origSelection: structuredClone(activeDoc.selection),
          moveAccumX: 0,
          moveAccumY: 0,
          samples: [],
          lassoPts: [],
        };
        return;
      }
      setIsDraggingSelection(true);
      interactionRef.current = {
        mode: 'marquee',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
      };
      setDragBox({ kind: activeTool, x: coords.x, y: coords.y, w: 0, h: 0 });
      return;
    }

    if (activeTool === 'lasso') {
      if (!e.shiftKey && !e.altKey && activeDoc.selection && isPointInSelection(activeDoc.selection, coords.x, coords.y)) {
        setIsDraggingSelection(true);
        interactionRef.current = {
          mode: 'move-selection',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startDocX: coords.x,
          startDocY: coords.y,
          startPanX: 0,
          startPanY: 0,
          origSelection: structuredClone(activeDoc.selection),
          moveAccumX: 0,
          moveAccumY: 0,
          samples: [],
          lassoPts: [],
        };
        return;
      }
      setIsDraggingSelection(true);
      const pts = [{ x: coords.x, y: coords.y }];
      interactionRef.current = {
        mode: 'lasso',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: pts,
      };
      setLassoPreview(pts);
      return;
    }

    if (activeTool === 'magic-wand') {
      const layer = getActiveRasterLayer();
      if (!layer) return;
      const surface = sharedTextureManager.getSurface(layer.id);
      if (!surface) return;
      const sel = magicWandSelect(
        surface.ctx,
        activeDoc.width,
        activeDoc.height,
        coords.x - layer.transform.x,
        coords.y - layer.transform.y,
        tolerance
      );
      setSelection(sel);
      setStatusNotification(`Zauberstab-Auswahl erstellt (Toleranz ${tolerance})`);
      return;
    }

    if (activeTool === 'crop') {
      interactionRef.current = {
        mode: 'crop',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
      };
      setDragBox({ kind: 'crop', x: coords.x, y: coords.y, w: 0, h: 0 });
      return;
    }

    if (activeTool === 'fill') {
      const layer = getActiveRasterLayer();
      if (!layer) return;
      const surface = sharedTextureManager.ensureSurface(layer.id, activeDoc.width, activeDoc.height);
      const before = sharedTextureManager.cloneSurfaceData(layer.id);
      if (!before) return;
      const changed = floodFillSurface(
        surface.ctx,
        activeDoc.width,
        activeDoc.height,
        coords.x - layer.transform.x,
        coords.y - layer.transform.y,
        foregroundColor,
        tolerance,
        activeDoc.selection
      );
      if (changed) {
        sharedTextureManager.markDirty(layer.id);
        const after = sharedTextureManager.cloneSurfaceData(layer.id);
        if (after) commitRasterStroke(layer.id, 'Füllwerkzeug', 'fill', before, after);
        compositorRef.current?.requestRender();
      }
      return;
    }

    if (activeTool === 'gradient') {
      interactionRef.current = {
        mode: 'gradient',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
      };
      setGradientLine({ x1: coords.x, y1: coords.y, x2: coords.x, y2: coords.y });
      return;
    }

    if (isShapeDragTool(activeTool)) {
      const resolvedKind = shapeToolToKind(activeTool) ?? shapeKind;
      interactionRef.current = {
        mode: 'shape',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
      };
      setDragBox({
        kind: 'shape',
        x: coords.x,
        y: coords.y,
        w: 0,
        h: 0,
        x0: coords.x,
        y0: coords.y,
        x1: coords.x,
        y1: coords.y,
        shapeKind: resolvedKind,
      });
      return;
    }

    if (isFreeformPolygonTool(activeTool)) {
      if (penPoints.length >= 3) {
        const first = penPoints[0]!;
        if (Math.hypot(coords.x - first.x, coords.y - first.y) < 12 / viewport.zoom) {
          commitPenPath();
          return;
        }
      }
      setPenPoints((pts) => [...pts, { x: coords.x, y: coords.y }]);
      return;
    }

    if (activeTool === 'text') {
      setTextDraft({ docX: coords.x, docY: coords.y, value: '' });
      return;
    }

    // Clone Stamp Alt+Click sets source
    if (activeTool === 'clone-stamp' && e.altKey) {
      setCloneSource({ x: Math.round(coords.x), y: Math.round(coords.y) });
      setStatusNotification(`Kopierstempel-Quelle: ${Math.round(coords.x)}, ${Math.round(coords.y)}`);
      return;
    }

    // Retouch tools: healing, clone-stamp, smudge, dodge
    if (
      activeTool === 'healing' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'smudge' ||
      activeTool === 'dodge'
    ) {
      if (activeTool === 'clone-stamp' && !cloneSource) {
        setStatusNotification('Bitte zuerst Alt+Klick auf der Leinwand für die Stempel-Quelle.');
        return;
      }
      const layer = getActiveRasterLayer();
      if (!layer) return;
      const surface = sharedTextureManager.ensureSurface(layer.id, activeDoc.width, activeDoc.height);
      const beforeImage = sharedTextureManager.cloneSurfaceData(layer.id);
      const lx = coords.x - layer.transform.x;
      const ly = coords.y - layer.transform.y;
      const rad = brush.size * 0.5;
      const op = brush.opacity / 100;

      if (activeTool === 'healing') applyHealingDab(surface.ctx, lx, ly, rad, op);
      else if (activeTool === 'dodge') applyDodgeDab(surface.ctx, lx, ly, rad, op, e.altKey);
      else if (activeTool === 'clone-stamp' && cloneSource) {
        applyCloneDab(surface.ctx, cloneSource.x, cloneSource.y, lx, ly, rad, op);
      }

      sharedTextureManager.markDirty(layer.id);
      compositorRef.current?.requestRender();

      interactionRef.current = {
        mode: 'retouch',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        layerId: layer.id,
        beforeImage,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
        cloneStartDst: { x: lx, y: ly },
        lastDocPt: { x: lx, y: ly },
      };
      return;
    }

    // Texturstempel tool on active raster layer
    if (activeTool === 'texture-stamp') {
      const layer = getActiveRasterLayer();
      if (!layer) return;
      const surface = sharedTextureManager.ensureSurface(layer.id, activeDoc.width, activeDoc.height);
      const beforeImage = sharedTextureManager.cloneSurfaceData(layer.id);
      const lx = coords.x - layer.transform.x;
      const ly = coords.y - layer.transform.y;
      stampTextureDab(
        surface.ctx,
        lx,
        ly,
        textureStamp.size * 0.5,
        textureStamp.hardness,
        textureStamp.opacity / 100,
        textureStamp.preset,
        textureStamp.scale,
        activeDoc.selection,
        textureStamp.customDataUrl
      );
      sharedTextureManager.markDirty(layer.id);
      compositorRef.current?.requestRender();

      if (textureStamp.mode === 'stamp') {
        const afterImage = sharedTextureManager.cloneSurfaceData(layer.id);
        if (beforeImage && afterImage) {
          commitRasterStroke(layer.id, 'Texturstempel', 'texture-stamp', beforeImage, afterImage);
        }
        return;
      }

      interactionRef.current = {
        mode: 'texture-stamp',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        layerId: layer.id,
        beforeImage,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [],
        lassoPts: [],
        lastDocPt: { x: lx, y: ly },
      };
      return;
    }

    // Calligraphy Zeichenstift tool on active raster layer
    if (activeTool === 'pen') {
      const layer = getActiveRasterLayer();
      if (!layer) return;
      const surface = sharedTextureManager.ensureSurface(layer.id, activeDoc.width, activeDoc.height);
      const beforeImage = sharedTextureManager.cloneSurfaceData(layer.id);
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1;
      const localX = coords.x - layer.transform.x;
      const localY = coords.y - layer.transform.y;
      const sample: StrokeSample = { x: localX, y: localY, pressure };
      drawCalligraphySegment(
        surface.ctx,
        sample,
        sample,
        calligraphy.size,
        calligraphy.angleDeg,
        calligraphy.thicknessPct,
        foregroundColor,
        calligraphy.opacity,
        calligraphy.pressureSize,
        activeDoc.selection
      );
      sharedTextureManager.markDirty(layer.id);
      compositorRef.current?.requestRender();

      interactionRef.current = {
        mode: 'calligraphy',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        layerId: layer.id,
        beforeImage,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [sample],
        lassoPts: [],
      };
      return;
    }

    // Brush / Eraser painting on active raster layer
    if (activeTool === 'brush' || activeTool === 'eraser') {
      const layer = getActiveRasterLayer();
      if (!layer) return;

      const surface = sharedTextureManager.ensureSurface(layer.id, activeDoc.width, activeDoc.height);
      const beforeImage = sharedTextureManager.cloneSurfaceData(layer.id);
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1;
      const localX = coords.x - layer.transform.x;
      const localY = coords.y - layer.transform.y;
      const sample: StrokeSample = { x: localX, y: localY, pressure };

      paintBetween(surface.ctx, sample, sample, activeTool === 'eraser', activeDoc.selection);
      sharedTextureManager.markDirty(layer.id);
      compositorRef.current?.requestRender();

      interactionRef.current = {
        mode: 'brush',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDocX: coords.x,
        startDocY: coords.y,
        startPanX: 0,
        startPanY: 0,
        layerId: layer.id,
        beforeImage,
        moveAccumX: 0,
        moveAccumY: 0,
        samples: [sample],
        lassoPts: [],
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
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
      autoFitRef.current = false;
      setViewport({
        panX: inter.startPanX + (e.clientX - inter.startClientX),
        panY: inter.startPanY + (e.clientY - inter.startClientY),
      });
      return;
    }

    if (inter.mode === 'pixel-brush' && inter.layerId && pixelMaskMeta) {
      const { gx, gy } = docToMaskCell(
        coords.x,
        coords.y,
        pixelMaskMeta.gridWidth,
        pixelMaskMeta.gridHeight
      );
      const surface = sharedTextureManager.getSurface(inter.layerId);
      if (surface && inter.lastDocPt) {
        const colorHex = rgbaToHex(foregroundColor);
        drawPixelLine(
          surface.ctx,
          inter.lastDocPt.x,
          inter.lastDocPt.y,
          gx,
          gy,
          pixelMaskBrushSize,
          colorHex,
          pixelMaskErase
        );
        inter.lastDocPt = { x: gx, y: gy };
        sharedTextureManager.markDirty(inter.layerId);
        compositorRef.current?.requestRender();
      }
      return;
    }

    if (inter.mode === 'pixel-shape' && inter.pixelMaskStart && pixelMaskMeta) {
      const { gx, gy } = docToMaskCell(
        coords.x,
        coords.y,
        pixelMaskMeta.gridWidth,
        pixelMaskMeta.gridHeight
      );
      setPixelShapeDrag({
        x0: inter.pixelMaskStart.gx,
        y0: inter.pixelMaskStart.gy,
        x1: Math.floor(gx),
        y1: Math.floor(gy),
      });
      return;
    }

    const snapEdgeDelta = (edges: number[], axis: 'x' | 'y'): number => {
      if (!snapToGuides || !activeDoc || activeDoc.guides.length === 0) return 0;
      const threshold = 6 / Math.max(0.1, viewport.zoom);
      let bestDelta = 0;
      let bestDist = threshold + 0.0001;
      for (const g of activeDoc.guides) {
        if (g.axis !== axis) continue;
        for (const edge of edges) {
          const dist = Math.abs(g.position - edge);
          if (dist < bestDist) {
            bestDist = dist;
            bestDelta = g.position - edge;
          }
        }
      }
      return bestDelta;
    };

    if (inter.mode === 'move-vector' && inter.layerId && inter.vectorObjId && inter.origVecBounds) {
      let dx = coords.x - inter.startDocX;
      let dy = coords.y - inter.startDocY;
      const b = inter.origVecBounds;
      dx += snapEdgeDelta([b.x + dx, b.x + b.width * 0.5 + dx, b.x + b.width + dx], 'x');
      dy += snapEdgeDelta([b.y + dy, b.y + b.height * 0.5 + dy, b.y + b.height + dy], 'y');
      const layer = activeDoc?.layers.find((l) => l.id === inter.layerId);
      const obj = layer?.vectorObjects?.find((o) => o.id === inter.vectorObjId);
      if (obj) {
        if ((obj.kind === 'path' || obj.kind === 'polygon') && inter.beforeVectorObjects) {
          const origObj = inter.beforeVectorObjects.find((o) => o.id === inter.vectorObjId);
          if (origObj?.points) {
            const shifted = origObj.points.map((pt) => ({
              ...pt,
              x: pt.x + dx,
              y: pt.y + dy,
            }));
            updateVectorObjectLive(inter.layerId, inter.vectorObjId, {
              x: b.x + dx,
              y: b.y + dy,
              points: shifted,
            });
            return;
          }
        }
        updateVectorObjectLive(inter.layerId, inter.vectorObjId, {
          x: Math.round(b.x + dx),
          y: Math.round(b.y + dy),
        });
      }
      return;
    }

    if (inter.mode === 'resize-vector' && inter.layerId && inter.vectorObjId && inter.origVecBounds) {
      const dx = coords.x - inter.startDocX;
      const dy = coords.y - inter.startDocY;
      const b = inter.origVecBounds;
      const handle = inter.resizeHandle ?? 'se';
      let nx = b.x;
      let ny = b.y;
      let nw = b.width;
      let nh = b.height;

      if (handle.includes('e')) nw = Math.max(8, b.width + dx);
      if (handle.includes('s')) nh = Math.max(8, b.height + dy);
      if (handle.includes('w')) {
        nw = Math.max(8, b.width - dx);
        nx = b.x + (b.width - nw);
      }
      if (handle.includes('n')) {
        nh = Math.max(8, b.height - dy);
        ny = b.y + (b.height - nh);
      }

      updateVectorObjectLive(inter.layerId, inter.vectorObjId, {
        x: Math.round(nx),
        y: Math.round(ny),
        width: Math.round(nw),
        height: Math.round(nh),
      });
      return;
    }

    if (inter.mode === 'move-selection' && inter.origSelection) {
      const s = inter.origSelection;
      let dx = coords.x - inter.startDocX;
      let dy = coords.y - inter.startDocY;
      dx += snapEdgeDelta([s.x + dx, s.x + s.width * 0.5 + dx, s.x + s.width + dx], 'x');
      dy += snapEdgeDelta([s.y + dy, s.y + s.height * 0.5 + dy, s.y + s.height + dy], 'y');
      setSelection(shiftSelectionState(s, Math.round(dx), Math.round(dy), false));
      return;
    }

    if (
      inter.mode === 'move-selection-pixels' &&
      inter.layerId &&
      inter.origSelection &&
      inter.cutBaseCanvas &&
      inter.floatingCanvas
    ) {
      const dx = Math.round(coords.x - inter.startDocX);
      const dy = Math.round(coords.y - inter.startDocY);
      const surf = sharedTextureManager.getSurface(inter.layerId);
      if (surf) {
        surf.ctx.clearRect(0, 0, surf.width, surf.height);
        surf.ctx.drawImage(inter.cutBaseCanvas, 0, 0);
        surf.ctx.drawImage(inter.floatingCanvas, dx, dy);
        sharedTextureManager.markDirty(inter.layerId);
        compositorRef.current?.requestRender();
      }
      setSelection(shiftSelectionState(inter.origSelection, dx, dy, false));
      return;
    }

    if (inter.mode === 'move-layer' && inter.layerId) {
      let dxDoc = (e.clientX - inter.startClientX) / viewport.zoom;
      let dyDoc = (e.clientY - inter.startClientY) / viewport.zoom;
      if (snapToGuides && activeDoc && activeDoc.guides.length > 0) {
        const layer = activeDoc.layers.find((l) => l.id === inter.layerId);
        if (layer) {
          const baseX = layer.transform.x - inter.moveAccumX;
          const baseY = layer.transform.y - inter.moveAccumY;
          dxDoc += snapEdgeDelta([baseX + dxDoc, baseX + activeDoc.width * 0.5 + dxDoc, baseX + activeDoc.width + dxDoc], 'x');
          dyDoc += snapEdgeDelta([baseY + dyDoc, baseY + activeDoc.height * 0.5 + dyDoc, baseY + activeDoc.height + dyDoc], 'y');
        }
      }
      const stepX = dxDoc - inter.moveAccumX;
      const stepY = dyDoc - inter.moveAccumY;
      inter.moveAccumX = dxDoc;
      inter.moveAccumY = dyDoc;
      moveLayerPosition(inter.layerId, stepX, stepY, false);
      return;
    }

    if (inter.mode === 'marquee' || inter.mode === 'crop' || inter.mode === 'shape') {
      const x = Math.min(inter.startDocX, coords.x);
      const y = Math.min(inter.startDocY, coords.y);
      const w = Math.abs(coords.x - inter.startDocX);
      const h = Math.abs(coords.y - inter.startDocY);
      const kind =
        inter.mode === 'crop'
          ? 'crop'
          : inter.mode === 'shape'
          ? 'shape'
          : activeTool === 'marquee-ellipse'
          ? 'marquee-ellipse'
          : 'marquee-rect';
      const resolvedShapeKind = inter.mode === 'shape' ? shapeToolToKind(activeTool) ?? shapeKind : undefined;
      setDragBox({
        kind,
        x,
        y,
        w,
        h,
        x0: inter.startDocX,
        y0: inter.startDocY,
        x1: coords.x,
        y1: coords.y,
        shapeKind: resolvedShapeKind,
      });
      return;
    }

    if (inter.mode === 'lasso') {
      inter.lassoPts.push({ x: coords.x, y: coords.y });
      setLassoPreview([...inter.lassoPts]);
      return;
    }

    if (inter.mode === 'gradient') {
      setGradientLine({ x1: inter.startDocX, y1: inter.startDocY, x2: coords.x, y2: coords.y });
      return;
    }

    if (inter.mode === 'retouch' && inter.layerId && activeDoc) {
      const layer = activeDoc.layers.find((l) => l.id === inter.layerId);
      const surface = sharedTextureManager.getSurface(inter.layerId);
      if (!layer || !surface) return;
      const lx = coords.x - layer.transform.x;
      const ly = coords.y - layer.transform.y;
      const rad = brush.size * 0.5;
      const op = brush.opacity / 100;

      if (activeTool === 'healing') applyHealingDab(surface.ctx, lx, ly, rad, op);
      else if (activeTool === 'dodge') applyDodgeDab(surface.ctx, lx, ly, rad, op, e.altKey);
      else if (activeTool === 'smudge' && inter.lastDocPt) {
        applySmudgeDab(surface.ctx, inter.lastDocPt.x, inter.lastDocPt.y, lx, ly, rad, op);
      } else if (activeTool === 'clone-stamp' && cloneSource && inter.cloneStartDst) {
        const sx = cloneSource.x + (lx - inter.cloneStartDst.x);
        const sy = cloneSource.y + (ly - inter.cloneStartDst.y);
        applyCloneDab(surface.ctx, sx, sy, lx, ly, rad, op);
      }
      inter.lastDocPt = { x: lx, y: ly };
      sharedTextureManager.markDirty(inter.layerId);
      compositorRef.current?.requestRender();
      return;
    }

    if (inter.mode === 'texture-stamp' && inter.layerId && activeDoc) {
      const layer = activeDoc.layers.find((l) => l.id === inter.layerId);
      const surface = sharedTextureManager.getSurface(inter.layerId);
      if (!layer || !surface) return;
      const lx = coords.x - layer.transform.x;
      const ly = coords.y - layer.transform.y;
      const prev = inter.lastDocPt ?? { x: lx, y: ly };
      const dist = Math.hypot(lx - prev.x, ly - prev.y);
      const step = Math.max(4, textureStamp.size * 0.22);
      if (dist >= step) {
        const steps = Math.max(1, Math.floor(dist / step));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          stampTextureDab(
            surface.ctx,
            prev.x + (lx - prev.x) * t,
            prev.y + (ly - prev.y) * t,
            textureStamp.size * 0.5,
            textureStamp.hardness,
            textureStamp.opacity / 100,
            textureStamp.preset,
            textureStamp.scale,
            activeDoc.selection,
            textureStamp.customDataUrl
          );
        }
        inter.lastDocPt = { x: lx, y: ly };
        sharedTextureManager.markDirty(inter.layerId);
        compositorRef.current?.requestRender();
      }
      return;
    }

    if (inter.mode === 'calligraphy' && inter.layerId && activeDoc) {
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
      const drawSeg = (a: StrokeSample, b: StrokeSample) =>
        drawCalligraphySegment(
          surface.ctx,
          a,
          b,
          calligraphy.size,
          calligraphy.angleDeg,
          calligraphy.thicknessPct,
          foregroundColor,
          calligraphy.opacity,
          calligraphy.pressureSize,
          activeDoc.selection
        );

      if (calligraphy.smoothing > 15 && samples.length >= 3) {
        const p0 = samples[samples.length - 3]!;
        const p1 = samples[samples.length - 2]!;
        const p2 = samples[samples.length - 1]!;
        const p3 = next;
        let last = p1;
        for (let t = 0.25; t <= 1; t += 0.25) {
          const pt = interpolateCatmullRom(p0, p1, p2, p3, t);
          drawSeg(last, pt);
          last = pt;
        }
        drawSeg(p2, next);
      } else {
        drawSeg(prev, next);
      }

      samples.push(next);
      sharedTextureManager.markDirty(inter.layerId);
      compositorRef.current?.requestRender();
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
          paintBetween(surface.ctx, last, pt, erase, activeDoc.selection);
          last = pt;
        }
        paintBetween(surface.ctx, p2, next, erase, activeDoc.selection);
      } else {
        paintBetween(surface.ctx, prev, next, erase, activeDoc.selection);
      }

      samples.push(next);
      sharedTextureManager.markDirty(inter.layerId);
      compositorRef.current?.requestRender();
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLElement>) => {
    const inter = interactionRef.current;

    if (inter.mode === 'pixel-brush' && inter.layerId && inter.beforeImage) {
      const afterImage = sharedTextureManager.cloneSurfaceData(inter.layerId);
      if (afterImage) {
        commitRasterStroke(
          inter.layerId,
          pixelMaskErase ? 'Pixelmaske radieren' : 'Pixelmaske Pinsel',
          'brush',
          inter.beforeImage,
          afterImage
        );
        if (!pixelMaskErase) {
          addRecentColor(rgbaToHex(foregroundColor));
        }
      }
    } else if (
      inter.mode === 'pixel-shape' &&
      inter.layerId &&
      inter.beforeImage &&
      pixelShapeDrag &&
      pixelMaskMeta
    ) {
      const surface = sharedTextureManager.getSurface(inter.layerId);
      if (surface) {
        const colorHex = rgbaToHex(foregroundColor);
        rasterizePixelShape(
          surface.ctx,
          shapeKind,
          pixelShapeDrag.x0,
          pixelShapeDrag.y0,
          pixelShapeDrag.x1,
          pixelShapeDrag.y1,
          colorHex,
          pixelMaskShapeFilled,
          pixelMaskErase,
          shapeStrokeWidth
        );
        sharedTextureManager.markDirty(inter.layerId);
        const afterImage = sharedTextureManager.cloneSurfaceData(inter.layerId);
        if (afterImage) {
          const shapeLabel = SHAPE_LABELS[shapeKind];
          commitRasterStroke(
            inter.layerId,
            `Pixelmaske ${shapeLabel}`,
            'shape-rect',
            inter.beforeImage,
            afterImage
          );
          if (!pixelMaskErase) {
            addRecentColor(colorHex);
          }
        }
        compositorRef.current?.requestRender();
      }
      setPixelShapeDrag(null);
    } else if (
      (inter.mode === 'brush' ||
        inter.mode === 'retouch' ||
        inter.mode === 'calligraphy' ||
        inter.mode === 'texture-stamp') &&
      inter.layerId &&
      inter.beforeImage
    ) {
      const afterImage = sharedTextureManager.cloneSurfaceData(inter.layerId);
      if (afterImage) {
        const label = TOOL_BY_ID[activeTool].label;
        commitRasterStroke(inter.layerId, label, activeTool, inter.beforeImage, afterImage);
      }
    } else if (inter.mode === 'move-selection' && inter.origSelection) {
      const clientDist = e
        ? Math.hypot(e.clientX - inter.startClientX, e.clientY - inter.startClientY)
        : 10;
      if (clientDist < 3 && activeTool !== 'move') {
        setSelection(null);
      } else if (inter.origSelection.shape === 'mask' && e) {
        const coords = screenToDoc(e.clientX, e.clientY);
        const dx = Math.round(coords.x - inter.startDocX);
        const dy = Math.round(coords.y - inter.startDocY);
        setSelection(shiftSelectionState(inter.origSelection, dx, dy, true));
      }
    } else if (inter.mode === 'move-selection-pixels' && inter.layerId && inter.beforeImage && inter.origSelection) {
      const coords = e ? screenToDoc(e.clientX, e.clientY) : { x: inter.startDocX, y: inter.startDocY };
      const dx = Math.round(coords.x - inter.startDocX);
      const dy = Math.round(coords.y - inter.startDocY);
      if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
        const afterImage = sharedTextureManager.cloneSurfaceData(inter.layerId);
        if (afterImage) {
          commitRasterStroke(inter.layerId, 'Auswahl verschieben', 'move', inter.beforeImage, afterImage);
        }
        if (inter.origSelection.shape === 'mask') {
          setSelection(shiftSelectionState(inter.origSelection, dx, dy, true));
        }
      }
    } else if (
      inter.mode === 'move-layer' &&
      inter.layerId &&
      (Math.abs(inter.moveAccumX) > 0.5 || Math.abs(inter.moveAccumY) > 0.5)
    ) {
      moveLayerPosition(inter.layerId, -inter.moveAccumX, -inter.moveAccumY, false);
      moveLayerPosition(inter.layerId, inter.moveAccumX, inter.moveAccumY, true);
    } else if (
      (inter.mode === 'move-vector' || inter.mode === 'resize-vector') &&
      inter.layerId &&
      inter.beforeVectorObjects
    ) {
      commitVectorObjectsChange(
        inter.layerId,
        inter.mode === 'move-vector' ? 'Vektorobjekt verschieben' : 'Vektorobjekt skalieren',
        inter.beforeVectorObjects,
        inter.beforeSelectedVectorId ?? null
      );
    } else if (inter.mode === 'marquee' && dragBox) {
      if (dragBox.w >= 3 && dragBox.h >= 3) {
        setSelection({
          shape: dragBox.kind === 'marquee-ellipse' ? 'ellipse' : 'rect',
          x: Math.round(dragBox.x),
          y: Math.round(dragBox.y),
          width: Math.round(dragBox.w),
          height: Math.round(dragBox.h),
        });
      } else {
        setSelection(null);
      }
      setDragBox(null);
    } else if (inter.mode === 'lasso') {
      if (inter.lassoPts.length >= 3) {
        const xs = inter.lassoPts.map((p) => p.x);
        const ys = inter.lassoPts.map((p) => p.y);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const maxX = Math.max(...xs);
        const maxY = Math.max(...ys);
        setSelection({
          shape: 'polygon',
          x: Math.round(minX),
          y: Math.round(minY),
          width: Math.max(1, Math.round(maxX - minX)),
          height: Math.max(1, Math.round(maxY - minY)),
          points: inter.lassoPts,
        });
      }
      setLassoPreview([]);
    } else if (inter.mode === 'crop' && dragBox && activeDoc) {
      if (dragBox.w >= 16 && dragBox.h >= 16) {
        const cx = Math.max(0, Math.round(dragBox.x));
        const cy = Math.max(0, Math.round(dragBox.y));
        const cw = Math.min(activeDoc.width - cx, Math.round(dragBox.w));
        const ch = Math.min(activeDoc.height - cy, Math.round(dragBox.h));
        if (cw >= 8 && ch >= 8) {
          cropDocument(cx, cy, cw, ch);
          setTimeout(() => fitToScreen(cw, ch), 25);
          setStatusNotification(`Zugeschnitten auf ${cw} × ${ch} px`);
        }
      }
      setDragBox(null);
    } else if (inter.mode === 'gradient' && gradientLine && activeDoc) {
      const layer = getActiveRasterLayer();
      if (layer && Math.hypot(gradientLine.x2 - gradientLine.x1, gradientLine.y2 - gradientLine.y1) > 4) {
        const surf = sharedTextureManager.ensureSurface(layer.id, activeDoc.width, activeDoc.height);
        const before = sharedTextureManager.cloneSurfaceData(layer.id);
        if (before) {
          const ctx = surf.ctx;
          ctx.save();
          if (activeDoc.selection) applySelectionClip(ctx, activeDoc.selection);
          const x1 = gradientLine.x1 - layer.transform.x;
          const y1 = gradientLine.y1 - layer.transform.y;
          const x2 = gradientLine.x2 - layer.transform.x;
          const y2 = gradientLine.y2 - layer.transform.y;
          const r = Math.hypot(x2 - x1, y2 - y1);
          const grad =
            gradientKind === 'radial'
              ? ctx.createRadialGradient(x1, y1, 0, x1, y1, r)
              : ctx.createLinearGradient(x1, y1, x2, y2);
          grad.addColorStop(0, rgbaToHex(foregroundColor));
          grad.addColorStop(1, rgbaToHex(backgroundColor));
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, activeDoc.width, activeDoc.height);
          ctx.restore();
          sharedTextureManager.markDirty(layer.id);
          const after = sharedTextureManager.cloneSurfaceData(layer.id);
          if (after) commitRasterStroke(layer.id, 'Verlauf', 'gradient', before, after);
          compositorRef.current?.requestRender();
        }
      }
      setGradientLine(null);
    } else if (inter.mode === 'shape' && dragBox && activeDoc) {
      const resolvedKind = dragBox.shapeKind ?? shapeToolToKind(activeTool) ?? shapeKind;
      const lineLen = Math.hypot(
        (dragBox.x1 ?? dragBox.x + dragBox.w) - (dragBox.x0 ?? dragBox.x),
        (dragBox.y1 ?? dragBox.y + dragBox.h) - (dragBox.y0 ?? dragBox.y)
      );
      const valid = resolvedKind === 'line' ? lineLen >= 6 : dragBox.w >= 6 && dragBox.h >= 6;
      if (valid) {
        const layerId = ensureActiveVectorLayerId();
        if (layerId) {
          const obj = buildVectorShapeObject({
            id: makeVectorId(),
            shapeKind: resolvedKind,
            x: dragBox.x,
            y: dragBox.y,
            width: dragBox.w,
            height: dragBox.h,
            lineStart:
              dragBox.x0 !== undefined && dragBox.y0 !== undefined
                ? { x: dragBox.x0, y: dragBox.y0 }
                : undefined,
            lineEnd:
              dragBox.x1 !== undefined && dragBox.y1 !== undefined
                ? { x: dragBox.x1, y: dragBox.y1 }
                : undefined,
            fillHex: rgbaToHex(foregroundColor),
            strokeHex: shapeStrokeWidth > 0 ? rgbaToHex(backgroundColor) : null,
            strokeWidth: shapeStrokeWidth,
            cornerRadius: shapeCornerRadius,
          });
          addVectorObject(layerId, obj, `${obj.name} zeichnen`);
        }
      }
      setDragBox(null);
    }

    setIsDraggingSelection(false);
    interactionRef.current.mode = 'none';
    interactionRef.current.beforeImage = null;
    interactionRef.current.origSelection = null;
    interactionRef.current.cutBaseCanvas = null;
    interactionRef.current.floatingCanvas = null;
    interactionRef.current.beforeVectorObjects = undefined;
    interactionRef.current.samples = [];
  };

  const commitTextDraft = () => {
    if (!textDraft || !textDraft.value.trim()) {
      setTextDraft(null);
      return;
    }
    const layerId = ensureActiveVectorLayerId();
    if (!layerId) {
      setTextDraft(null);
      return;
    }
    const textVal = textDraft.value.trim();
    const estWidth = Math.max(80, textVal.length * textFontSize * 0.58);
    const estHeight = Math.max(textFontSize * 1.25, textVal.split('\n').length * textFontSize * 1.2);
    const obj: VectorObject = {
      id: makeVectorId(),
      name: `Text: ${textVal.slice(0, 14)}`,
      kind: 'text',
      x: Math.round(textDraft.docX),
      y: Math.round(textDraft.docY),
      width: Math.round(estWidth),
      height: Math.round(estHeight),
      rotationDeg: 0,
      fill: rgbaToHex(foregroundColor),
      stroke: null,
      strokeWidth: 0,
      opacity: 1,
      cornerRadius: 0,
      text: textVal,
      fontFamily: textFontFamily,
      fontSize: textFontSize,
      fontWeight: 600,
    };
    addVectorObject(layerId, obj, 'Text erstellen');
    setTextDraft(null);
  };

  const isBrushCursor =
    !spacePressed &&
    !isPixelMask &&
    (activeTool === 'brush' ||
      activeTool === 'eraser' ||
      activeTool === 'healing' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'smudge' ||
      activeTool === 'dodge');

  const isCalligraphyCursor = !spacePressed && !isPixelMask && activeTool === 'pen';
  const isTextureStampCursor = !spacePressed && !isPixelMask && activeTool === 'texture-stamp';

  const cursorCss = spacePressed ? 'grab' : TOOL_BY_ID[activeTool].cursor;

  // Selected Vector Object for bounding box overlay
  const selectedVecEntry = (() => {
    if (!activeDoc || !activeDoc.selectedVectorObjectId) return null;
    for (const l of activeDoc.layers) {
      if (!l.visible) continue;
      const obj = l.vectorObjects?.find((o) => o.id === activeDoc.selectedVectorObjectId);
      if (obj) return { layer: l, obj, bounds: getVectorObjectBounds(obj) };
    }
    return null;
  })();

  const startResizeVector = (handle: string, e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!selectedVecEntry || !activeDoc) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = screenToDoc(e.clientX, e.clientY);
    interactionRef.current = {
      mode: 'resize-vector',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startDocX: coords.x,
      startDocY: coords.y,
      startPanX: 0,
      startPanY: 0,
      layerId: selectedVecEntry.layer.id,
      vectorObjId: selectedVecEntry.obj.id,
      resizeHandle: handle,
      beforeVectorObjects: structuredClone(selectedVecEntry.layer.vectorObjects ?? []),
      beforeSelectedVectorId: activeDoc.selectedVectorObjectId,
      origVecBounds: selectedVecEntry.bounds,
      moveAccumX: 0,
      moveAccumY: 0,
      samples: [],
      lassoPts: [],
    };
  };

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

      {/* Canvas + Rulers + Interactive Overlays */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerMove={(e) => {
          if (interactionRef.current.mode === 'resize-vector') handlePointerMove(e);
        }}
        onPointerUp={() => {
          if (interactionRef.current.mode === 'resize-vector') handlePointerUp();
        }}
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
          onDoubleClick={() => {
            if (isFreeformPolygonTool(activeTool) && penPoints.length >= 2) commitPenPath();
          }}
          style={{ cursor: cursorCss }}
          className="w-full h-full block touch-none"
        />

        {/* SVG Overlays: Marching Ants Selection, Drag Boxes, Gradient Line, Pen Path */}
        {activeDoc && (
          <svg className="pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible">
            {/* Active Selection Marching Ants */}
            {activeDoc.selection && (() => {
              const sel = activeDoc.selection;
              const sx = docLeftScreen + sel.x * viewport.zoom;
              const sy = docTopScreen + sel.y * viewport.zoom;
              const sw = sel.width * viewport.zoom;
              const sh = sel.height * viewport.zoom;

              if (sel.shape === 'ellipse') {
                return (
                  <g>
                    <ellipse cx={sx + sw / 2} cy={sy + sh / 2} rx={sw / 2} ry={sh / 2} fill="none" stroke="#000" strokeWidth={1} />
                    <ellipse cx={sx + sw / 2} cy={sy + sh / 2} rx={sw / 2} ry={sh / 2} fill="none" stroke="#fff" strokeWidth={1} strokeDasharray="6 6" className="pf-marching-ants" />
                  </g>
                );
              }
              if (sel.shape === 'polygon' && sel.points && sel.points.length >= 3) {
                const ptsAttr = sel.points
                  .map((p) => `${docLeftScreen + p.x * viewport.zoom},${docTopScreen + p.y * viewport.zoom}`)
                  .join(' ');
                return (
                  <g>
                    <polygon points={ptsAttr} fill="none" stroke="#000" strokeWidth={1} />
                    <polygon points={ptsAttr} fill="none" stroke="#fff" strokeWidth={1} strokeDasharray="6 6" className="pf-marching-ants" />
                  </g>
                );
              }
              return (
                <g>
                  <rect x={sx} y={sy} width={sw} height={sh} fill="none" stroke="#000" strokeWidth={1} />
                  <rect x={sx} y={sy} width={sw} height={sh} fill="none" stroke="#fff" strokeWidth={1} strokeDasharray="6 6" className="pf-marching-ants" />
                </g>
              );
            })()}

            {/* Drag Box Preview (Marquee / Crop / Shape) */}
            {dragBox && (() => {
              const bx = docLeftScreen + dragBox.x * viewport.zoom;
              const by = docTopScreen + dragBox.y * viewport.zoom;
              const bw = dragBox.w * viewport.zoom;
              const bh = dragBox.h * viewport.zoom;
              if (dragBox.kind === 'marquee-ellipse' || (dragBox.kind === 'shape' && dragBox.shapeKind === 'ellipse')) {
                return <ellipse cx={bx + bw / 2} cy={by + bh / 2} rx={bw / 2} ry={bh / 2} fill="rgba(59,130,246,0.12)" stroke="#60a5fa" strokeWidth={1.5} strokeDasharray="4 4" />;
              }
              if (dragBox.kind === 'shape' && dragBox.shapeKind === 'line') {
                const x1 = docLeftScreen + (dragBox.x0 ?? dragBox.x) * viewport.zoom;
                const y1 = docTopScreen + (dragBox.y0 ?? dragBox.y) * viewport.zoom;
                const x2 = docLeftScreen + (dragBox.x1 ?? dragBox.x + dragBox.w) * viewport.zoom;
                const y2 = docTopScreen + (dragBox.y1 ?? dragBox.y + dragBox.h) * viewport.zoom;
                return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#60a5fa" strokeWidth={Math.max(2, shapeStrokeWidth * viewport.zoom * 0.4)} strokeLinecap="round" strokeDasharray="5 4" />;
              }
              if (dragBox.kind === 'shape' && dragBox.shapeKind && dragBox.shapeKind !== 'rect') {
                const pts = buildShapePoints(dragBox.shapeKind, bx, by, bw, bh).map((p) => `${p.x},${p.y}`).join(' ');
                return <polygon points={pts} fill="rgba(59,130,246,0.12)" stroke="#60a5fa" strokeWidth={1.5} strokeDasharray="4 4" />;
              }
              return (
                <rect
                  x={bx}
                  y={by}
                  width={bw}
                  height={bh}
                  rx={dragBox.kind === 'shape' && dragBox.shapeKind === 'rect' ? Math.min(shapeCornerRadius * viewport.zoom, Math.min(bw, bh) * 0.5) : 0}
                  fill={dragBox.kind === 'crop' ? 'rgba(255,255,255,0.06)' : 'rgba(59,130,246,0.12)'}
                  stroke={dragBox.kind === 'crop' ? '#facc15' : '#60a5fa'}
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
              );
            })()}

            {/* Lasso Live Preview */}
            {lassoPreview.length >= 2 && (
              <polyline
                points={lassoPreview
                  .map((p) => `${docLeftScreen + p.x * viewport.zoom},${docTopScreen + p.y * viewport.zoom}`)
                  .join(' ')}
                fill="none"
                stroke="#60a5fa"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            )}

            {/* Gradient Preview Line */}
            {gradientLine && (
              <line
                x1={docLeftScreen + gradientLine.x1 * viewport.zoom}
                y1={docTopScreen + gradientLine.y1 * viewport.zoom}
                x2={docLeftScreen + gradientLine.x2 * viewport.zoom}
                y2={docTopScreen + gradientLine.y2 * viewport.zoom}
                stroke="#f8fafc"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            )}

            {/* Pen Path Anchor Points */}
            {penPoints.length > 0 && (
              <g>
                <polyline
                  points={penPoints
                    .map((p) => `${docLeftScreen + p.x * viewport.zoom},${docTopScreen + p.y * viewport.zoom}`)
                    .join(' ')}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth={1.5}
                />
                {penPoints.map((pt, idx) => (
                  <rect
                    key={idx}
                    x={docLeftScreen + pt.x * viewport.zoom - 3.5}
                    y={docTopScreen + pt.y * viewport.zoom - 3.5}
                    width={7}
                    height={7}
                    fill={idx === 0 ? '#60a5fa' : '#ffffff'}
                    stroke="#1e3a8a"
                    strokeWidth={1.2}
                  />
                ))}
              </g>
            )}
            {/* Pixelmaske Bounds Frame & Grid Overlay (strictly square 1:1 cells) */}
            {isPixelMask && pixelMaskMeta && activeLayer && (() => {
              const rect = getPixelMaskDocRect(
                activeDoc.width,
                activeDoc.height,
                pixelMaskMeta.gridWidth,
                pixelMaskMeta.gridHeight
              );
              const cellPx = rect.cellSize * viewport.zoom;
              const mx = docLeftScreen + (rect.x + activeLayer.transform.x) * viewport.zoom;
              const my = docTopScreen + (rect.y + activeLayer.transform.y) * viewport.zoom;
              const mw = rect.width * viewport.zoom;
              const mh = rect.height * viewport.zoom;
              const patId = `pm-grid-${activeLayer.id}`;
              return (
                <g>
                  {pixelMaskMeta.showGrid && cellPx >= 4 && (
                    <>
                      <defs>
                        <pattern
                          id={patId}
                          x={mx}
                          y={my}
                          width={cellPx}
                          height={cellPx}
                          patternUnits="userSpaceOnUse"
                        >
                          <path
                            d={`M ${cellPx} 0 L 0 0 0 ${cellPx}`}
                            fill="none"
                            stroke="rgba(255,255,255,0.2)"
                            strokeWidth={0.75}
                          />
                        </pattern>
                      </defs>
                      <rect x={mx} y={my} width={mw} height={mh} fill={`url(#${patId})`} />
                    </>
                  )}
                  <rect
                    x={mx}
                    y={my}
                    width={mw}
                    height={mh}
                    fill="none"
                    stroke="rgba(96,165,250,0.75)"
                    strokeWidth={1}
                    strokeDasharray="4 3"
                  />
                </g>
              );
            })()}

            {/* Pixelmaske Shape Preview */}
            {isPixelMask && pixelMaskMeta && activeLayer && pixelShapeDrag && (() => {
              const rect = getPixelMaskDocRect(
                activeDoc.width,
                activeDoc.height,
                pixelMaskMeta.gridWidth,
                pixelMaskMeta.gridHeight
              );
              const cellPx = rect.cellSize * viewport.zoom;
              const mx = docLeftScreen + (rect.x + activeLayer.transform.x) * viewport.zoom;
              const my = docTopScreen + (rect.y + activeLayer.transform.y) * viewport.zoom;
              const minX = Math.min(pixelShapeDrag.x0, pixelShapeDrag.x1);
              const minY = Math.min(pixelShapeDrag.y0, pixelShapeDrag.y1);
              const maxX = Math.max(pixelShapeDrag.x0, pixelShapeDrag.x1);
              const maxY = Math.max(pixelShapeDrag.y0, pixelShapeDrag.y1);
              const sx = mx + minX * cellPx;
              const sy = my + minY * cellPx;
              const sw = (maxX - minX + 1) * cellPx;
              const sh = (maxY - minY + 1) * cellPx;
              const strokeCol = pixelMaskErase ? '#f87171' : rgbaToHex(foregroundColor);
              if (shapeKind === 'ellipse') {
                return (
                  <ellipse
                    cx={sx + sw / 2}
                    cy={sy + sh / 2}
                    rx={sw / 2}
                    ry={sh / 2}
                    fill={pixelMaskShapeFilled ? `${strokeCol}33` : 'none'}
                    stroke={strokeCol}
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                  />
                );
              }
              if (shapeKind === 'line') {
                return (
                  <line
                    x1={mx + (pixelShapeDrag.x0 + 0.5) * cellPx}
                    y1={my + (pixelShapeDrag.y0 + 0.5) * cellPx}
                    x2={mx + (pixelShapeDrag.x1 + 0.5) * cellPx}
                    y2={my + (pixelShapeDrag.y1 + 0.5) * cellPx}
                    stroke={strokeCol}
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                  />
                );
              }
              if (shapeKind !== 'rect') {
                const pts = buildShapePoints(shapeKind, sx, sy, sw, sh).map((p) => `${p.x},${p.y}`).join(' ');
                return (
                  <polygon
                    points={pts}
                    fill={pixelMaskShapeFilled ? `${strokeCol}33` : 'none'}
                    stroke={strokeCol}
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                  />
                );
              }
              return (
                <rect
                  x={sx}
                  y={sy}
                  width={sw}
                  height={sh}
                  fill={pixelMaskShapeFilled ? `${strokeCol}33` : 'none'}
                  stroke={strokeCol}
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
              );
            })()}

            {/* Pixelmaske Snapped Brush Cell Cursor */}
            {isPixelMask &&
              pixelMaskMeta &&
              activeLayer &&
              activeTool === 'brush' &&
              !spacePressed &&
              cursorOverlay.visible &&
              (() => {
                const rect = getPixelMaskDocRect(
                  activeDoc.width,
                  activeDoc.height,
                  pixelMaskMeta.gridWidth,
                  pixelMaskMeta.gridHeight
                );
                const cellPx = rect.cellSize * viewport.zoom;
                const mx = docLeftScreen + (rect.x + activeLayer.transform.x) * viewport.zoom;
                const my = docTopScreen + (rect.y + activeLayer.transform.y) * viewport.zoom;
                const hoverDocX = (cursorOverlay.x - docLeftScreen) / viewport.zoom;
                const hoverDocY = (cursorOverlay.y - docTopScreen) / viewport.zoom;
                const { gx, gy } = docToMaskCell(
                  hoverDocX,
                  hoverDocY,
                  pixelMaskMeta.gridWidth,
                  pixelMaskMeta.gridHeight
                );
                const s = Math.max(1, Math.round(pixelMaskBrushSize));
                const half = Math.floor((s - 1) / 2);
                const rx = mx + (Math.floor(gx) - half) * cellPx;
                const ry = my + (Math.floor(gy) - half) * cellPx;
                return (
                  <g>
                    <rect
                      x={rx}
                      y={ry}
                      width={s * cellPx}
                      height={s * cellPx}
                      fill={pixelMaskErase ? 'rgba(239,68,68,0.18)' : `${rgbaToHex(foregroundColor)}33`}
                      stroke="#000000"
                      strokeWidth={2}
                    />
                    <rect
                      x={rx}
                      y={ry}
                      width={s * cellPx}
                      height={s * cellPx}
                      fill="none"
                      stroke={pixelMaskErase ? '#fca5a5' : '#ffffff'}
                      strokeWidth={1}
                    />
                  </g>
                );
              })()}
            {/* Global Pixel Grid Overlay on standard documents when zoomed in >= 400% */}
            {showPixelGrid && !isPixelMask && viewport.zoom >= 4 && (() => {
              const cellPx = viewport.zoom;
              const patId = `pf-doc-pixel-grid-${activeDoc.id}`;
              return (
                <g>
                  <defs>
                    <pattern
                      id={patId}
                      x={docLeftScreen}
                      y={docTopScreen}
                      width={cellPx}
                      height={cellPx}
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d={`M ${cellPx} 0 L 0 0 0 ${cellPx}`}
                        fill="none"
                        stroke="rgba(255,255,255,0.16)"
                        strokeWidth={0.75}
                      />
                    </pattern>
                  </defs>
                  <rect
                    x={docLeftScreen}
                    y={docTopScreen}
                    width={activeDoc.width * viewport.zoom}
                    height={activeDoc.height * viewport.zoom}
                    fill={`url(#${patId})`}
                  />
                </g>
              );
            })()}

            {/* Quick-Mask Mode Translucent Red Overlay */}
            {quickMaskMode && !isPixelMask && (() => {
              const dw = activeDoc.width * viewport.zoom;
              const dh = activeDoc.height * viewport.zoom;
              const sel = activeDoc.selection;
              const maskId = `pf-qm-mask-${activeDoc.id}`;
              return (
                <g>
                  <defs>
                    <mask id={maskId}>
                      <rect x={docLeftScreen} y={docTopScreen} width={dw} height={dh} fill="#ffffff" />
                      {sel?.shape === 'ellipse' && (
                        <ellipse
                          cx={docLeftScreen + (sel.x + sel.width * 0.5) * viewport.zoom}
                          cy={docTopScreen + (sel.y + sel.height * 0.5) * viewport.zoom}
                          rx={(sel.width * 0.5) * viewport.zoom}
                          ry={(sel.height * 0.5) * viewport.zoom}
                          fill="#000000"
                        />
                      )}
                      {sel?.shape === 'polygon' && sel.points && sel.points.length >= 3 && (
                        <polygon
                          points={sel.points
                            .map((p) => `${docLeftScreen + p.x * viewport.zoom},${docTopScreen + p.y * viewport.zoom}`)
                            .join(' ')}
                          fill="#000000"
                        />
                      )}
                      {sel && sel.shape !== 'ellipse' && sel.shape !== 'polygon' && (
                        <rect
                          x={docLeftScreen + sel.x * viewport.zoom}
                          y={docTopScreen + sel.y * viewport.zoom}
                          width={sel.width * viewport.zoom}
                          height={sel.height * viewport.zoom}
                          fill="#000000"
                        />
                      )}
                    </mask>
                  </defs>
                  <rect
                    x={docLeftScreen}
                    y={docTopScreen}
                    width={dw}
                    height={dh}
                    fill="rgba(239, 68, 68, 0.28)"
                    mask={`url(#${maskId})`}
                  />
                  <rect
                    x={docLeftScreen}
                    y={docTopScreen}
                    width={dw}
                    height={dh}
                    fill="none"
                    stroke="rgba(248, 113, 113, 0.85)"
                    strokeWidth={1.5}
                  />
                </g>
              );
            })()}
          </svg>
        )}

        {/* Quick-Mask Indicator Badge */}
        {quickMaskMode && !isPixelMask && (
          <div className="pointer-events-none absolute top-7 left-7 z-20 px-2 py-0.5 rounded-sm bg-[#7f1d1d]/85 border border-[#ef4444]/70 text-[10px] font-medium text-[#fecaca]">
            Quick-Mask-Modus (Q)
          </div>
        )}

        {/* Floating Selection Action Bar (shown right next to the selection when finished drawing) */}
        {activeDoc?.selection && !isPixelMask && !isDraggingSelection && !dragBox && lassoPreview.length === 0 && (() => {
          const sel = activeDoc.selection;
          const isRaster = activeLayer?.type === 'raster';
          const left = Math.max(8, Math.min(viewportSize.width - 390, docLeftScreen + sel.x * viewport.zoom));
          const rawTop = docTopScreen + (sel.y + sel.height) * viewport.zoom + 8;
          const top =
            rawTop + 36 > viewportSize.height
              ? Math.max(8, docTopScreen + sel.y * viewport.zoom - 36)
              : Math.max(8, rawTop);
          return (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{ left: `${left}px`, top: `${top}px` }}
              className="absolute z-20 flex items-center gap-1 bg-[#1b1b1f]/95 border border-[#3a3a44] rounded-md px-1.5 py-1 shadow-2xl"
            >
              <button
                type="button"
                disabled={!isRaster}
                title={isRaster ? 'Auswahl mit Vordergrundfarbe füllen' : 'Nur auf Malebenen (Raster) verfügbar'}
                onClick={() => fillSelection(foregroundColor)}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#3b82f6] text-[#ececef] hover:text-white rounded-sm cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Füllen
              </button>
              <button
                type="button"
                disabled={!isRaster}
                title={isRaster ? 'Auswahl auf neue Ebene kopieren (Strg+J)' : 'Nur auf Malebenen (Raster) verfügbar'}
                onClick={copySelectionToNewLayer}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#3b82f6] text-[#ececef] hover:text-white rounded-sm cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Auf neue Ebene
              </button>
              <button
                type="button"
                onClick={invertSelection}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#3b82f6] text-[#ececef] hover:text-white rounded-sm cursor-pointer whitespace-nowrap"
              >
                Umkehren
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sel.width >= 4 && sel.height >= 4) {
                    cropDocument(sel.x, sel.y, sel.width, sel.height);
                    setTimeout(() => fitToScreen(sel.width, sel.height), 25);
                  }
                }}
                className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#3b82f6] text-[#ececef] hover:text-white rounded-sm cursor-pointer whitespace-nowrap"
              >
                Zuschneiden
              </button>
              <button
                type="button"
                disabled={!isRaster}
                title={isRaster ? 'Pixel in der Auswahl löschen (Entf)' : 'Nur auf Malebenen (Raster) verfügbar'}
                onClick={deleteSelectionPixels}
                className="px-2 py-0.5 text-[11px] bg-[#7f1d1d]/40 hover:bg-[#991b1b]/70 text-[#fca5a5] rounded-sm cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Löschen
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="px-1.5 py-0.5 text-[11px] text-[#a1a1aa] hover:text-white rounded-sm cursor-pointer whitespace-nowrap"
                title="Auswahl aufheben (Strg+D)"
              >
                ✕
              </button>
            </div>
          );
        })()}

        {/* Selected Vector Object Bounding Box & Resize Handles */}
        {selectedVecEntry && moveShowTransformControls && (
          <div
            style={{
              left: `${docLeftScreen + (selectedVecEntry.bounds.x + selectedVecEntry.layer.transform.x) * viewport.zoom}px`,
              top: `${docTopScreen + (selectedVecEntry.bounds.y + selectedVecEntry.layer.transform.y) * viewport.zoom}px`,
              width: `${selectedVecEntry.bounds.width * viewport.zoom}px`,
              height: `${selectedVecEntry.bounds.height * viewport.zoom}px`,
            }}
            className="pointer-events-none absolute border border-[#3b82f6] z-10"
          >
            {(['nw', 'ne', 'sw', 'se'] as const).map((h) => {
              const posClass =
                h === 'nw'
                  ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                  : h === 'ne'
                  ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                  : h === 'sw'
                  ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                  : '-bottom-1.5 -right-1.5 cursor-nwse-resize';
              return (
                <div
                  key={h}
                  onPointerDown={(e) => startResizeVector(h, e)}
                  className={`pointer-events-auto absolute w-2.5 h-2.5 bg-white border border-[#2563eb] rounded-[1px] ${posClass}`}
                />
              );
            })}
          </div>
        )}

        {/* Inline Text Entry Box */}
        {textDraft && (
          <div
            style={{
              left: `${docLeftScreen + textDraft.docX * viewport.zoom}px`,
              top: `${docTopScreen + textDraft.docY * viewport.zoom}px`,
            }}
            className="absolute z-30 bg-[#1b1b1f] border border-[#3b82f6] rounded-sm p-1.5 shadow-xl flex items-center gap-1.5"
          >
            <input
              autoFocus
              type="text"
              value={textDraft.value}
              onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTextDraft();
                if (e.key === 'Escape') setTextDraft(null);
              }}
              placeholder="Text eingeben..."
              className="bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1 text-[12px] text-white outline-none w-48"
            />
            <button
              type="button"
              onClick={commitTextDraft}
              className="px-2 py-1 text-[11px] bg-[#3b82f6] hover:bg-[#2563eb] text-white rounded-sm cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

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

        {/* Dynamic Brush / Retouch Cursor Ring */}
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

        {/* Calligraphy Angled Nib Cursor Preview */}
        {isCalligraphyCursor && cursorOverlay.visible && (
          <div
            style={{
              width: `${Math.max(6, calligraphy.size * viewport.zoom)}px`,
              height: `${Math.max(2, calligraphy.size * viewport.zoom * (calligraphy.thicknessPct / 100))}px`,
              transform: `translate3d(${cursorOverlay.x}px, ${cursorOverlay.y}px, 0) translate(-50%, -50%) rotate(${calligraphy.angleDeg}deg)`,
            }}
            className="pointer-events-none absolute top-0 left-0 rounded-full border border-white shadow-[0_0_0_1px_rgba(0,0,0,0.75)] z-10"
          />
        )}

        {/* Texture Stamp Cursor Ring */}
        {isTextureStampCursor && cursorOverlay.visible && (
          <div
            style={{
              width: `${Math.max(8, textureStamp.size * viewport.zoom)}px`,
              height: `${Math.max(8, textureStamp.size * viewport.zoom)}px`,
              transform: `translate3d(${cursorOverlay.x}px, ${cursorOverlay.y}px, 0) translate(-50%, -50%)`,
            }}
            className="pointer-events-none absolute top-0 left-0 rounded-full border border-dashed border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)] z-10"
          />
        )}
      </div>
    </div>
  );
};
