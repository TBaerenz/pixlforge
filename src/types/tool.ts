export type ToolId =
  | 'move'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'magic-wand'
  | 'crop'
  | 'eyedropper'
  | 'healing'
  | 'brush'
  | 'clone-stamp'
  | 'eraser'
  | 'gradient'
  | 'fill'
  | 'smudge'
  | 'dodge'
  | 'pen'
  | 'text'
  | 'shape-rect'
  | 'hand'
  | 'zoom';

export interface ToolDefinition {
  id: ToolId;
  label: string;
  shortcut: string;
  groupId: string;
  cursor: string;
}

export interface BrushSettings {
  size: number; // 1..500 px
  hardness: number; // 0..100 %
  opacity: number; // 1..100 %
  flow: number; // 1..100 %
  spacing: number; // 1..200 %
  smoothing: number; // 0..100 %
  pressureSize: boolean;
  pressureOpacity: boolean;
}

export type VectorShapeKind = 'rect' | 'ellipse' | 'polygon';
export type GradientKind = 'linear' | 'radial';

export interface ViewportTransform {
  panX: number; // screen px offset of document center
  panY: number;
  zoom: number; // 1 = 100%
}

export interface RGBAColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

export interface HSBColor {
  h: number; // 0..360
  s: number; // 0..100
  b: number; // 0..100
}
