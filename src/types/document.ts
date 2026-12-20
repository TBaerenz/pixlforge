export type BlendMode =
  | 'normal'
  | 'dissolve'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export const BLEND_MODE_OPTIONS: ReadonlyArray<{
  value: BlendMode;
  label: string;
  group: 'Standard' | 'Abdunkeln' | 'Aufhellen' | 'Kontrast' | 'Vergleich' | 'Komponente';
}> = [
  { value: 'normal', label: 'Normal', group: 'Standard' },
  { value: 'dissolve', label: 'Sprenkeln', group: 'Standard' },
  { value: 'darken', label: 'Abdunkeln', group: 'Abdunkeln' },
  { value: 'multiply', label: 'Multiplizieren', group: 'Abdunkeln' },
  { value: 'color-burn', label: 'Farbig nachbelichten', group: 'Abdunkeln' },
  { value: 'linear-burn', label: 'Linear nachbelichten', group: 'Abdunkeln' },
  { value: 'darker-color', label: 'Dunklere Farbe', group: 'Abdunkeln' },
  { value: 'lighten', label: 'Aufhellen', group: 'Aufhellen' },
  { value: 'screen', label: 'Negativ multiplizieren', group: 'Aufhellen' },
  { value: 'color-dodge', label: 'Farbig abwedeln', group: 'Aufhellen' },
  { value: 'linear-dodge', label: 'Linear abwedeln (Add.)', group: 'Aufhellen' },
  { value: 'lighter-color', label: 'Hellere Farbe', group: 'Aufhellen' },
  { value: 'overlay', label: 'Ineinanderkopieren', group: 'Kontrast' },
  { value: 'soft-light', label: 'Weiches Licht', group: 'Kontrast' },
  { value: 'hard-light', label: 'Hartes Licht', group: 'Kontrast' },
  { value: 'vivid-light', label: 'Strahlendes Licht', group: 'Kontrast' },
  { value: 'linear-light', label: 'Lineares Licht', group: 'Kontrast' },
  { value: 'pin-light', label: 'Lichtpunkt', group: 'Kontrast' },
  { value: 'hard-mix', label: 'Harte Mischung', group: 'Kontrast' },
  { value: 'difference', label: 'Differenz', group: 'Vergleich' },
  { value: 'exclusion', label: 'Ausschluss', group: 'Vergleich' },
  { value: 'subtract', label: 'Subtrahieren', group: 'Vergleich' },
  { value: 'divide', label: 'Dividieren', group: 'Vergleich' },
  { value: 'hue', label: 'Farbton', group: 'Komponente' },
  { value: 'saturation', label: 'Sättigung', group: 'Komponente' },
  { value: 'color', label: 'Farbe', group: 'Komponente' },
  { value: 'luminosity', label: 'Luminanz', group: 'Komponente' },
];

export type LayerType =
  | 'raster'
  | 'vector'
  | 'pixel-mask'
  | 'adjustment'
  | 'text'
  | 'shape'
  | 'group'
  | 'smart-object';

export interface PixelMaskMeta {
  gridWidth: number;
  gridHeight: number;
  showGrid: boolean;
}

export type PixelMaskResizeAnchor =
  | 'top-left'
  | 'top'
  | 'top-right'
  | 'left'
  | 'center'
  | 'right'
  | 'bottom-left'
  | 'bottom'
  | 'bottom-right';

export type PixelMaskResizeMode = 'anchor' | 'scale';

export interface LayerLockState {
  transparentPixels: boolean;
  imagePixels: boolean;
  position: boolean;
  all: boolean;
}

export interface LayerTransform {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
  skewX: number;
  skewY: number;
}

export interface VectorPoint {
  x: number;
  y: number;
  inX?: number;
  inY?: number;
  outX?: number;
  outY?: number;
}

export type VectorObjectKind = 'rect' | 'ellipse' | 'polygon' | 'path' | 'text';

export interface VectorObject {
  id: string;
  name: string;
  kind: VectorObjectKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  opacity: number;
  cornerRadius: number;
  sides?: number;
  points?: VectorPoint[];
  closed?: boolean;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
}

export interface LayerMask {
  id: string;
  enabled: boolean;
  inverted: boolean;
  density: number; // 0..1
  feather: number; // px
  width: number;
  height: number;
}

export interface LayerStyles {
  dropShadow?: {
    enabled: boolean;
    color: string;
    opacity: number;
    angle: number;
    distance: number;
    size: number;
  };
  stroke?: {
    enabled: boolean;
    color: string;
    width: number;
    position: 'inside' | 'center' | 'outside';
    opacity: number;
  };
  colorOverlay?: {
    enabled: boolean;
    color: string;
    opacity: number;
    blendMode: BlendMode;
  };
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  opacity: number; // 0..1
  fillOpacity: number; // 0..1
  blendMode: BlendMode;
  clippingMask: boolean;
  locked: LayerLockState;
  transform: LayerTransform;
  parentId: string | null;
  expanded?: boolean; // for group layers
  mask: LayerMask | null;
  styles: LayerStyles;
  vectorObjects?: VectorObject[];
  pixelMask?: PixelMaskMeta;
  /** Monotonic revision incremented when pixel/vector buffer changes */
  pixelRevision: number;
  /** Optional inline thumbnail data URL for the Layers panel */
  thumbnailDataUrl?: string;
}

export interface Guide {
  id: string;
  axis: 'x' | 'y';
  position: number; // document px
}

export type DocumentColorProfile = 'sRGB' | 'Display P3' | 'Adobe RGB (Sim.)';

export type BackgroundFillPreset = 'transparent' | 'white' | 'black' | 'custom';

export type SelectionShape = 'rect' | 'ellipse' | 'polygon' | 'mask';

export interface SelectionState {
  shape: SelectionShape;
  x: number;
  y: number;
  width: number;
  height: number;
  points?: Array<{ x: number; y: number }>;
  /** Optional pixel mask (0 or 255 per pixel) for Magic Wand selections */
  maskData?: Uint8Array;
  maskWidth?: number;
  maskHeight?: number;
}

export interface PixlDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  dpi: number;
  bitDepth: 8 | 16;
  colorProfile: DocumentColorProfile;
  backgroundColor: string | null; // null => transparent checkerboard
  layers: Layer[]; // ordered bottom-to-top internally, rendered top-to-bottom in UI
  activeLayerId: string | null;
  selectedLayerIds: string[];
  selectedVectorObjectId: string | null;
  guides: Guide[];
  selection: SelectionState | null;
  dirty: boolean;
  createdAt: number;
  updatedAt: number;
}
