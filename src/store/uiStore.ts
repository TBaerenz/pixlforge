import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { ViewportTransform } from '../types';

export type ActiveModal =
  | 'none'
  | 'new-document'
  | 'privacy'
  | 'add-layer'
  | 'create-pixel-mask'
  | 'resize-pixel-mask'
  | 'import-pixel-mask';
export type RightPanelTab = 'layers' | 'history' | 'properties' | 'color' | 'info';

export interface CursorSample {
  x: number;
  y: number;
  inside: boolean;
  rgba: [number, number, number, number] | null;
}

export interface HistogramBins {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
  pixelCount: number;
}

interface UIState {
  viewport: ViewportTransform;
  viewportSize: { width: number; height: number };
  showRulers: boolean;
  showGuides: boolean;
  snapToGuides: boolean;
  showPixelGrid: boolean;
  rightDockOpen: boolean;
  rightDockWidth: number;
  activeRightTab: RightPanelTab;
  activeModal: ActiveModal;
  cursorSample: CursorSample;
  histogram: HistogramBins | null;
  statusNotification: string | null;
  webglActive: boolean;
  pixelMaskResizeTarget: { layerId: string; initialWidth: number; initialHeight: number } | null;
  pixelMaskImportTargetLayerId: string | null;

  setViewport: (patch: Partial<ViewportTransform>) => void;
  setViewportSize: (width: number, height: number) => void;
  zoomByFactor: (factor: number, focalCssX?: number, focalCssY?: number) => void;
  fitToScreen: (docWidth: number, docHeight: number) => void;
  resetZoom100: () => void;
  toggleRulers: () => void;
  toggleGuides: () => void;
  toggleSnapToGuides: () => void;
  togglePixelGrid: () => void;
  setRightDockOpen: (open: boolean) => void;
  setRightDockWidth: (width: number) => void;
  setActiveRightTab: (tab: RightPanelTab) => void;
  setActiveModal: (modal: ActiveModal) => void;
  openResizePixelMaskModal: (layerId: string, initialWidth: number, initialHeight: number) => void;
  openImportPixelMaskModal: (targetLayerId?: string | null) => void;
  setCursorSample: (sample: CursorSample) => void;
  setHistogram: (bins: HistogramBins) => void;
  setStatusNotification: (msg: string | null) => void;
  setWebglActive: (active: boolean) => void;
}

export const useUIStore = create<UIState>()(
  immer((set) => ({
    viewport: { panX: 0, panY: 0, zoom: 0.65 },
    viewportSize: { width: 900, height: 600 },
    showRulers: true,
    showGuides: true,
    snapToGuides: true,
    showPixelGrid: true,
    rightDockOpen: true,
    rightDockWidth: 300,
    activeRightTab: 'layers',
    activeModal: 'none',
    cursorSample: { x: 0, y: 0, inside: false, rgba: null },
    histogram: null,
    statusNotification: null,
    webglActive: true,
    pixelMaskResizeTarget: null,
    pixelMaskImportTargetLayerId: null,

    setViewport: (patch) =>
      set((state) => {
        Object.assign(state.viewport, patch);
        state.viewport.zoom = Math.max(0.05, Math.min(32, state.viewport.zoom));
      }),

    setViewportSize: (width, height) =>
      set((state) => {
        state.viewportSize.width = width;
        state.viewportSize.height = height;
      }),

    zoomByFactor: (factor, focalCssX, focalCssY) =>
      set((state) => {
        const oldZoom = state.viewport.zoom;
        const newZoom = Math.max(0.05, Math.min(32, oldZoom * factor));
        if (Math.abs(newZoom - oldZoom) < 1e-6) return;

        if (focalCssX !== undefined && focalCssY !== undefined) {
          const cx = state.viewportSize.width * 0.5 + state.viewport.panX;
          const cy = state.viewportSize.height * 0.5 + state.viewport.panY;
          const dx = focalCssX - cx;
          const dy = focalCssY - cy;
          const ratio = newZoom / oldZoom;
          state.viewport.panX += dx * (1 - ratio);
          state.viewport.panY += dy * (1 - ratio);
        }
        state.viewport.zoom = newZoom;
      }),

    fitToScreen: (docWidth, docHeight) =>
      set((state) => {
        const rulerOffset = state.showRulers ? 20 : 0;
        const pad = 12;
        const availW = Math.max(80, state.viewportSize.width - rulerOffset - pad);
        const availH = Math.max(80, state.viewportSize.height - rulerOffset - pad);
        const z = Math.min(availW / Math.max(1, docWidth), availH / Math.max(1, docHeight), 32);
        state.viewport.zoom = Math.max(0.05, Number(z.toFixed(4)));
        state.viewport.panX = rulerOffset * 0.5;
        state.viewport.panY = rulerOffset * 0.5;
      }),

    resetZoom100: () =>
      set((state) => {
        state.viewport.zoom = 1;
        state.viewport.panX = 0;
        state.viewport.panY = 0;
      }),

    toggleRulers: () =>
      set((state) => {
        state.showRulers = !state.showRulers;
      }),

    toggleGuides: () =>
      set((state) => {
        state.showGuides = !state.showGuides;
      }),

    toggleSnapToGuides: () =>
      set((state) => {
        state.snapToGuides = !state.snapToGuides;
      }),

    togglePixelGrid: () =>
      set((state) => {
        state.showPixelGrid = !state.showPixelGrid;
      }),

    setRightDockOpen: (open) =>
      set((state) => {
        state.rightDockOpen = open;
      }),

    setRightDockWidth: (width) =>
      set((state) => {
        state.rightDockWidth = Math.max(240, Math.min(460, width));
      }),

    setActiveRightTab: (tab) =>
      set((state) => {
        state.activeRightTab = tab;
        state.rightDockOpen = true;
      }),

    setActiveModal: (modal) =>
      set((state) => {
        state.activeModal = modal;
        if (modal === 'none') {
          state.pixelMaskResizeTarget = null;
          state.pixelMaskImportTargetLayerId = null;
        }
      }),

    openResizePixelMaskModal: (layerId, initialWidth, initialHeight) =>
      set((state) => {
        state.pixelMaskResizeTarget = { layerId, initialWidth, initialHeight };
        state.activeModal = 'resize-pixel-mask';
      }),

    openImportPixelMaskModal: (targetLayerId = null) =>
      set((state) => {
        state.pixelMaskImportTargetLayerId = targetLayerId;
        state.activeModal = 'import-pixel-mask';
      }),

    setCursorSample: (sample) =>
      set((state) => {
        state.cursorSample = sample;
      }),

    setHistogram: (bins) =>
      set((state) => {
        state.histogram = bins;
      }),

    setStatusNotification: (msg) =>
      set((state) => {
        state.statusNotification = msg;
      }),

    setWebglActive: (active) =>
      set((state) => {
        state.webglActive = active;
      }),
  }))
);
