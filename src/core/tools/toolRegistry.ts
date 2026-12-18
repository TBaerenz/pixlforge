import type { ToolDefinition, ToolId } from '../../types';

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
    ],
  },
  {
    groupId: 'brush',
    primary: 'brush',
    tools: [
      { id: 'brush', label: 'Pinsel', shortcut: 'B', groupId: 'brush', cursor: 'none' },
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
    primary: 'gradient',
    tools: [
      { id: 'gradient', label: 'Verlaufswerkzeug', shortcut: 'G', groupId: 'fill', cursor: 'crosshair' },
      { id: 'fill', label: 'Füllwerkzeug', shortcut: 'G', groupId: 'fill', cursor: 'crosshair' },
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
    groupId: 'vector',
    primary: 'pen',
    tools: [
      { id: 'pen', label: 'Zeichenstift', shortcut: 'P', groupId: 'vector', cursor: 'crosshair' },
      { id: 'shape-rect', label: 'Rechteck-Form', shortcut: 'U', groupId: 'vector', cursor: 'crosshair' },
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
  {
    groupId: 'zoom',
    primary: 'zoom',
    tools: [
      { id: 'zoom', label: 'Zoom', shortcut: 'Z', groupId: 'zoom', cursor: 'zoom-in' },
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
  e: 'eraser',
  g: 'gradient',
  o: 'dodge',
  p: 'pen',
  u: 'shape-rect',
  t: 'text',
  h: 'hand',
  z: 'zoom',
};
