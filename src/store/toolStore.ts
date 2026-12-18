import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { BrushSettings, RGBAColor, ToolId } from '../types';

interface ToolState {
  activeTool: ToolId;
  foregroundColor: RGBAColor;
  backgroundColor: RGBAColor;
  quickMaskMode: boolean;
  brush: BrushSettings;
  moveAutoSelect: boolean;
  moveShowTransformControls: boolean;

  setActiveTool: (tool: ToolId) => void;
  setForegroundColor: (color: RGBAColor) => void;
  setBackgroundColor: (color: RGBAColor) => void;
  swapColors: () => void;
  resetDefaultColors: () => void;
  toggleQuickMask: () => void;
  updateBrush: (patch: Partial<BrushSettings>) => void;
  setMoveAutoSelect: (v: boolean) => void;
  setMoveShowTransformControls: (v: boolean) => void;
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
    moveShowTransformControls: false,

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

    setMoveAutoSelect: (v) =>
      set((state) => {
        state.moveAutoSelect = v;
      }),

    setMoveShowTransformControls: (v) =>
      set((state) => {
        state.moveShowTransformControls = v;
      }),
  }))
);
