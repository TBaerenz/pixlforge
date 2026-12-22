import type { LayerType, ToolDefinition, ToolId, VectorShapeKind } from '../../types';

export interface ToolGroup {
  groupId: string;
  primary: ToolId;
  tools: ToolDefinition[];
}

export const TOOL_GROUPS: ToolGroup[] = [
  {
    groupId: 'move',
    primary: 'move',
    tools: [
      { id: 'move', label: 'Verschieben', shortcut: 'V', groupId: 'move', cursor: 'default' },
    ],
  },
  {
    groupId: 'marquee',
    primary: 'marquee-rect',
    tools: [
      { id: 'marquee-rect', label: 'Auswahlrechteck', shortcut: 'M', groupId: 'marquee', cursor: 'crosshair' },
      { id: 'marquee-ellipse', label: 'Auswahlellipse', shortcut: 'M', groupId: 'marquee', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'lasso',
    primary: 'lasso',
    tools: [
      { id: 'lasso', label: 'Lasso', shortcut: 'L', groupId: 'lasso', cursor: 'crosshair' },
      { id: 'magic-wand', label: 'Zauberstab', shortcut: 'W', groupId: 'lasso', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'crop',
    primary: 'crop',
    tools: [
      { id: 'crop', label: 'Freistellungswerkzeug', shortcut: 'C', groupId: 'crop', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'eyedropper',
    primary: 'eyedropper',
    tools: [
      { id: 'eyedropper', label: 'Pipette', shortcut: 'I', groupId: 'eyedropper', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'retouch',
    primary: 'healing',
    tools: [
      { id: 'healing', label: 'Bereichsreparatur-Pinsel', shortcut: 'J', groupId: 'retouch', cursor: 'none' },
      { id: 'clone-stamp', label: 'Kopierstempel', shortcut: 'S', groupId: 'retouch', cursor: 'none' },
      { id: 'texture-stamp', label: 'Texturstempel', shortcut: 'S', groupId: 'retouch', cursor: 'none' },
    ],
  },
  {
    groupId: 'brush',
    primary: 'brush',
    tools: [
      { id: 'brush', label: 'Pinsel', shortcut: 'B', groupId: 'brush', cursor: 'none' },
      { id: 'pen', label: 'Zeichenstift (Kalligrafie)', shortcut: 'N', groupId: 'brush', cursor: 'none' },
      { id: 'smudge', label: 'Wischfinger', shortcut: 'B', groupId: 'brush', cursor: 'none' },
    ],
  },
  {
    groupId: 'eraser',
    primary: 'eraser',
    tools: [
      { id: 'eraser', label: 'Radiergummi', shortcut: 'E', groupId: 'eraser', cursor: 'none' },
    ],
  },
  {
    groupId: 'fill',
    primary: 'fill',
    tools: [
      { id: 'fill', label: 'Füllwerkzeug (Eimer)', shortcut: 'K', groupId: 'fill', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'gradient',
    primary: 'gradient',
    tools: [
      { id: 'gradient', label: 'Verlaufswerkzeug', shortcut: 'G', groupId: 'gradient', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'tonal',
    primary: 'dodge',
    tools: [
      { id: 'dodge', label: 'Abwedler', shortcut: 'O', groupId: 'tonal', cursor: 'none' },
    ],
  },
  {
    groupId: 'vector-polygon',
    primary: 'shape-polygon',
    tools: [
      { id: 'shape-polygon', label: 'Polygon (Punkte setzen)', shortcut: 'P', groupId: 'vector-polygon', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'shapes',
    primary: 'shape-rect',
    tools: [
      { id: 'shape-rect', label: 'Rechteck', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-ellipse', label: 'Ellipse', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-triangle', label: 'Dreieck', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-diamond', label: 'Raute', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-pentagon', label: 'Fünfeck', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-hexagon', label: 'Sechseck', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-star', label: 'Stern', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-star-8', label: '8-Zack-Stern', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-arrow', label: 'Pfeil', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-heart', label: 'Herz', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-cross', label: 'Kreuz', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-speech-bubble', label: 'Sprechblase', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-chevron', label: 'Winkel', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
      { id: 'shape-line', label: 'Linie', shortcut: 'U', groupId: 'shapes', cursor: 'crosshair' },
    ],
  },
  {
    groupId: 'text',
    primary: 'text',
    tools: [
      { id: 'text', label: 'Textwerkzeug', shortcut: 'T', groupId: 'text', cursor: 'text' },
    ],
  },
  {
    groupId: 'hand',
    primary: 'hand',
    tools: [
      { id: 'hand', label: 'Ansicht (Hand)', shortcut: 'H', groupId: 'hand', cursor: 'grab' },
    ],
  },
];

export const TOOL_BY_ID: Record<ToolId, ToolDefinition> = TOOL_GROUPS.flatMap((g) => g.tools).reduce(
  (acc, tool) => {
    acc[tool.id] = tool;
    return acc;
  },
  {} as Record<ToolId, ToolDefinition>
);

export const SHORTCUT_TO_TOOL: Record<string, ToolId> = {
  v: 'move',
  m: 'marquee-rect',
  l: 'lasso',
  w: 'magic-wand',
  c: 'crop',
  i: 'eyedropper',
  j: 'healing',
  s: 'clone-stamp',
  b: 'brush',
  n: 'pen',
  e: 'eraser',
  k: 'fill',
  g: 'gradient',
  o: 'dodge',
  p: 'shape-polygon',
  u: 'shape-rect',
  t: 'text',
  h: 'hand',
};

export function shapeToolToKind(toolId: ToolId): VectorShapeKind | null {
  switch (toolId) {
    case 'shape-rect':
      return 'rect';
    case 'shape-ellipse':
      return 'ellipse';
    case 'shape-triangle':
      return 'triangle';
    case 'shape-diamond':
      return 'diamond';
    case 'shape-pentagon':
      return 'pentagon';
    case 'shape-hexagon':
      return 'hexagon';
    case 'shape-polygon':
      return 'polygon';
    case 'shape-star':
      return 'star';
    case 'shape-star-8':
      return 'star-8';
    case 'shape-arrow':
      return 'arrow';
    case 'shape-heart':
      return 'heart';
    case 'shape-cross':
      return 'cross';
    case 'shape-speech-bubble':
      return 'speech-bubble';
    case 'shape-chevron':
      return 'chevron';
    case 'shape-line':
      return 'line';
    default:
      return null;
  }
}

export function isShapeTool(toolId: ToolId): boolean {
  return shapeToolToKind(toolId) !== null;
}

export function isFreeformPolygonTool(toolId: ToolId): boolean {
  return toolId === 'shape-polygon';
}

export function isShapeDragTool(toolId: ToolId): boolean {
  return isShapeTool(toolId) && toolId !== 'shape-polygon';
}

const GLOBAL_TOOLS: ReadonlySet<ToolId> = new Set(['move', 'crop', 'eyedropper', 'hand']);
const RASTER_TOOLS: ReadonlySet<ToolId> = new Set([
  'marquee-rect',
  'marquee-ellipse',
  'lasso',
  'magic-wand',
  'healing',
  'clone-stamp',
  'texture-stamp',
  'brush',
  'pen',
  'smudge',
  'eraser',
  'fill',
  'gradient',
  'dodge',
]);
const VECTOR_TOOLS: ReadonlySet<ToolId> = new Set([
  'shape-rect',
  'shape-ellipse',
  'shape-triangle',
  'shape-diamond',
  'shape-pentagon',
  'shape-hexagon',
  'shape-polygon',
  'shape-star',
  'shape-star-8',
  'shape-arrow',
  'shape-heart',
  'shape-cross',
  'shape-speech-bubble',
  'shape-chevron',
  'shape-line',
  'text',
]);

/**
 * Returns whether a tool directly operates on the currently selected layer type.
 * Used to highlight compatible tool icons in crisp white and dim incompatible ones.
 */
export function isToolCompatibleWithLayer(
  toolId: ToolId,
  layerType: LayerType | undefined
): boolean {
  if (!layerType) return GLOBAL_TOOLS.has(toolId);
  if (GLOBAL_TOOLS.has(toolId)) return true;

  if (layerType === 'pixel-mask') {
    return toolId === 'brush' || toolId === 'shape-rect';
  }

  if (layerType === 'vector' || layerType === 'shape' || layerType === 'text') {
    return VECTOR_TOOLS.has(toolId);
  }

  if (layerType === 'raster') {
    return RASTER_TOOLS.has(toolId);
  }

  // Group, adjustment, smart-object: only global tools apply directly
  return false;
}

