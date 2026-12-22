import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type {
  BrushSettings,
  CalligraphySettings,
  GradientKind,
  RGBAColor,
  TextureStampSettings,
  ToolId,
  VectorShapeKind,
} from '../types';

interface ToolState {
  activeTool: ToolId;
  foregroundColor: RGBAColor;
  backgroundColor: RGBAColor;
  quickMaskMode: boolean;
  brush: BrushSettings;
  moveAutoSelect: boolean;
  moveShowTransformControls: boolean;
  tolerance: number; // for Magic Wand & Flood Fill
  shapeKind: VectorShapeKind;
  shapeStrokeWidth: number;
  shapeCornerRadius: number;
  gradientKind: GradientKind;
  textFontFamily: string;
  textFontSize: number;
  availableFonts: string[];
  cloneSource: { x: number; y: number } | null;
  recentColors: string[];
  pixelMaskBrushSize: number;
  pixelMaskErase: boolean;
  pixelMaskShapeFilled: boolean;
  calligraphy: CalligraphySettings;
  textureStamp: TextureStampSettings;

  setActiveTool: (tool: ToolId) => void;
  setForegroundColor: (color: RGBAColor) => void;
  setBackgroundColor: (color: RGBAColor) => void;
  addRecentColor: (hex: string) => void;
  swapColors: () => void;
  resetDefaultColors: () => void;
  toggleQuickMask: () => void;
  updateBrush: (patch: Partial<BrushSettings>) => void;
  updateCalligraphy: (patch: Partial<CalligraphySettings>) => void;
  updateTextureStamp: (patch: Partial<TextureStampSettings>) => void;
  setMoveAutoSelect: (v: boolean) => void;
  setMoveShowTransformControls: (v: boolean) => void;
  setTolerance: (v: number) => void;
  setShapeKind: (kind: VectorShapeKind) => void;
  setShapeStrokeWidth: (w: number) => void;
  setShapeCornerRadius: (r: number) => void;
  setGradientKind: (k: GradientKind) => void;
  setTextFontFamily: (font: string) => void;
  setTextFontSize: (size: number) => void;
  addAvailableFont: (font: string) => void;
  setCloneSource: (pt: { x: number; y: number } | null) => void;
  setPixelMaskBrushSize: (size: number) => void;
  setPixelMaskErase: (erase: boolean) => void;
  setPixelMaskShapeFilled: (filled: boolean) => void;
}

export const useToolStore = create<ToolState>()(
  immer((set) => ({
    activeTool: 'brush',
    foregroundColor: { r: 96, g: 165, b: 250, a: 1 },
    backgroundColor: { r: 24, g: 24, b: 27, a: 1 },
    quickMaskMode: false,
    brush: {
      size: 24,
      hardness: 75,
      opacity: 100,
      flow: 100,
      spacing: 12,
      smoothing: 45,
      pressureSize: true,
      pressureOpacity: false,
    },
    moveAutoSelect: true,
    moveShowTransformControls: true,
    tolerance: 32,
    shapeKind: 'rect',
    shapeStrokeWidth: 2,
    shapeCornerRadius: 12,
    gradientKind: 'linear',
    textFontFamily: 'Inter',
    textFontSize: 48,
    availableFonts: ['Inter', 'JetBrains Mono'],
    cloneSource: null,
    recentColors: ['#60A5FA', '#EF4444', '#22C55E', '#FACC15', '#FFFFFF'],
    pixelMaskBrushSize: 1,
    pixelMaskErase: false,
    pixelMaskShapeFilled: true,
    calligraphy: {
      size: 20,
      angleDeg: 40,
      thicknessPct: 18,
      opacity: 100,
      smoothing: 55,
      pressureSize: true,
    },
    textureStamp: {
      preset: 'dots',
      size: 64,
      scale: 100,
      opacity: 100,
      hardness: 70,
      mode: 'paint',
      customDataUrl: null,
      customName: null,
    },

    setActiveTool: (tool) =>
      set((state) => {
        state.activeTool = tool;
      }),

    setForegroundColor: (color) =>
      set((state) => {
        state.foregroundColor = color;
      }),

    setBackgroundColor: (color) =>
      set((state) => {
        state.backgroundColor = color;
      }),

    addRecentColor: (hex) =>
      set((state) => {
        const normalized = hex.trim().toUpperCase();
        if (!/^#[0-9A-F]{6}$/.test(normalized)) return;
        const filtered = state.recentColors.filter((c) => c !== normalized);
        filtered.unshift(normalized);
        state.recentColors = filtered.slice(0, 25);
      }),

    swapColors: () =>
      set((state) => {
        const tmp = state.foregroundColor;
        state.foregroundColor = state.backgroundColor;
        state.backgroundColor = tmp;
      }),

    resetDefaultColors: () =>
      set((state) => {
        state.foregroundColor = { r: 0, g: 0, b: 0, a: 1 };
        state.backgroundColor = { r: 255, g: 255, b: 255, a: 1 };
      }),

    toggleQuickMask: () =>
      set((state) => {
        state.quickMaskMode = !state.quickMaskMode;
      }),

    updateBrush: (patch) =>
      set((state) => {
        Object.assign(state.brush, patch);
      }),

    updateCalligraphy: (patch) =>
      set((state) => {
        Object.assign(state.calligraphy, patch);
      }),

    updateTextureStamp: (patch) =>
      set((state) => {
        Object.assign(state.textureStamp, patch);
      }),

    setMoveAutoSelect: (v) =>
      set((state) => {
        state.moveAutoSelect = v;
      }),

    setMoveShowTransformControls: (v) =>
      set((state) => {
        state.moveShowTransformControls = v;
      }),

    setTolerance: (v) =>
      set((state) => {
        state.tolerance = Math.max(0, Math.min(255, v));
      }),

    setShapeKind: (kind) =>
      set((state) => {
        state.shapeKind = kind;
      }),

    setShapeStrokeWidth: (w) =>
      set((state) => {
        state.shapeStrokeWidth = Math.max(0, Math.min(64, w));
      }),

    setShapeCornerRadius: (r) =>
      set((state) => {
        state.shapeCornerRadius = Math.max(0, Math.min(200, r));
      }),

    setGradientKind: (k) =>
      set((state) => {
        state.gradientKind = k;
      }),

    setTextFontFamily: (font) =>
      set((state) => {
        state.textFontFamily = font;
      }),

    setTextFontSize: (size) =>
      set((state) => {
        state.textFontSize = Math.max(8, Math.min(400, size));
      }),

    addAvailableFont: (font) =>
      set((state) => {
        if (!state.availableFonts.includes(font)) {
          state.availableFonts.push(font);
        }
        state.textFontFamily = font;
      }),

    setCloneSource: (pt) =>
      set((state) => {
        state.cloneSource = pt;
      }),

    setPixelMaskBrushSize: (size) =>
      set((state) => {
        state.pixelMaskBrushSize = Math.max(1, Math.min(64, Math.round(size)));
      }),

    setPixelMaskErase: (erase) =>
      set((state) => {
        state.pixelMaskErase = erase;
      }),

    setPixelMaskShapeFilled: (filled) =>
      set((state) => {
        state.pixelMaskShapeFilled = filled;
      }),
  }))
);
