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
  | 'texture-stamp'
  | 'eraser'
  | 'gradient'
  | 'fill'
  | 'smudge'
  | 'dodge'
  | 'pen'
  | 'text'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'shape-triangle'
  | 'shape-diamond'
  | 'shape-pentagon'
  | 'shape-hexagon'
  | 'shape-polygon'
  | 'shape-star'
  | 'shape-star-8'
  | 'shape-arrow'
  | 'shape-heart'
  | 'shape-cross'
  | 'shape-speech-bubble'
  | 'shape-chevron'
  | 'shape-line'
  | 'hand';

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

export interface CalligraphySettings {
  size: number; // 2..160 px (nib width)
  angleDeg: number; // -90..90 deg
  thicknessPct: number; // 5..100 % (flatness ratio)
  opacity: number; // 1..100 %
  smoothing: number; // 0..100 %
  pressureSize: boolean;
}

export type TexturePresetId =
  | 'dots'
  | 'wood'
  | 'stone'
  | 'brick'
  | 'grid'
  | 'waves'
  | 'marble'
  | 'stars'
  | 'custom';

export interface TextureStampSettings {
  preset: TexturePresetId;
  size: number; // 8..300 px
  scale: number; // 25..300 %
  opacity: number; // 1..100 %
  hardness: number; // 0..100 %
  mode: 'paint' | 'stamp';
  customDataUrl: string | null;
  customName: string | null;
}

export type VectorShapeKind =
  | 'rect'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'polygon'
  | 'star'
  | 'star-8'
  | 'arrow'
  | 'heart'
  | 'cross'
  | 'speech-bubble'
  | 'chevron'
  | 'line';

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
