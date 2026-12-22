import type { Layer, VectorObject, VectorPoint, VectorShapeKind } from '../../types';
import { sharedTextureManager } from './TextureManager';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function buildPolygonPoints(
  x: number,
  y: number,
  w: number,
  h: number,
  sides = 6
): VectorPoint[] {
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const rx = w * 0.5;
  const ry = h * 0.5;
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  });
}

export function buildStarPoints(
  x: number,
  y: number,
  w: number,
  h: number,
  points = 5,
  innerRatio = 0.44
): VectorPoint[] {
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const rx = w * 0.5;
  const ry = h * 0.5;
  const total = points * 2;
  return Array.from({ length: total }, (_, i) => {
    const a = (i / total) * Math.PI * 2 - Math.PI / 2;
    const scale = i % 2 === 0 ? 1 : innerRatio;
    return { x: cx + Math.cos(a) * rx * scale, y: cy + Math.sin(a) * ry * scale };
  });
}

export function buildShapePoints(
  kind: VectorShapeKind,
  x: number,
  y: number,
  w: number,
  h: number
): VectorPoint[] {
  switch (kind) {
    case 'triangle':
      return [
        { x: x + w * 0.5, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    case 'diamond':
      return [
        { x: x + w * 0.5, y },
        { x: x + w, y: y + h * 0.5 },
        { x: x + w * 0.5, y: y + h },
        { x, y: y + h * 0.5 },
      ];
    case 'pentagon':
      return buildPolygonPoints(x, y, w, h, 5);
    case 'hexagon':
    case 'polygon':
      return buildPolygonPoints(x, y, w, h, 6);
    case 'star':
      return buildStarPoints(x, y, w, h, 5, 0.44);
    case 'star-8':
      return buildStarPoints(x, y, w, h, 8, 0.52);
    case 'arrow':
      return [
        { x, y: y + h * 0.3 },
        { x: x + w * 0.58, y: y + h * 0.3 },
        { x: x + w * 0.58, y },
        { x: x + w, y: y + h * 0.5 },
        { x: x + w * 0.58, y: y + h },
        { x: x + w * 0.58, y: y + h * 0.7 },
        { x, y: y + h * 0.7 },
      ];
    case 'chevron':
      return [
        { x, y },
        { x: x + w * 0.62, y },
        { x: x + w, y: y + h * 0.5 },
        { x: x + w * 0.62, y: y + h },
        { x, y: y + h },
        { x: x + w * 0.38, y: y + h * 0.5 },
      ];
    case 'cross':
      return [
        { x: x + w * 0.34, y },
        { x: x + w * 0.66, y },
        { x: x + w * 0.66, y: y + h * 0.34 },
        { x: x + w, y: y + h * 0.34 },
        { x: x + w, y: y + h * 0.66 },
        { x: x + w * 0.66, y: y + h * 0.66 },
        { x: x + w * 0.66, y: y + h },
        { x: x + w * 0.34, y: y + h },
        { x: x + w * 0.34, y: y + h * 0.66 },
        { x, y: y + h * 0.66 },
        { x, y: y + h * 0.34 },
        { x: x + w * 0.34, y: y + h * 0.34 },
      ];
    case 'speech-bubble': {
      const r = Math.min(w, h) * 0.14;
      const bodyH = h * 0.78;
      return [
        { x: x + r, y },
        { x: x + w - r, y },
        { x: x + w, y: y + r },
        { x: x + w, y: y + bodyH - r },
        { x: x + w - r, y: y + bodyH },
        { x: x + w * 0.42, y: y + bodyH },
        { x: x + w * 0.22, y: y + h },
        { x: x + w * 0.26, y: y + bodyH },
        { x: x + r, y: y + bodyH },
        { x, y: y + bodyH - r },
        { x, y: y + r },
      ];
    }
    case 'heart': {
      // Parametric heart curve normalized cleanly into [x..x+w, y..y+h]
      const steps = 32;
      const raw: Array<{ px: number; py: number }> = [];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const px = 16 * Math.pow(Math.sin(t), 3);
        const py = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        raw.push({ px, py });
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      const spanX = Math.max(0.001, maxX - minX);
      const spanY = Math.max(0.001, maxY - minY);
      return raw.map((pt) => ({
        x: x + ((pt.px - minX) / spanX) * w,
        y: y + ((pt.py - minY) / spanY) * h,
      }));
    }
    default:
      return [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
  }
}

export const SHAPE_LABELS: Record<VectorShapeKind, string> = {
  rect: 'Rechteck',
  ellipse: 'Ellipse',
  triangle: 'Dreieck',
  diamond: 'Raute',
  pentagon: 'Fünfeck',
  hexagon: 'Sechseck',
  polygon: 'Polygon',
  star: 'Stern',
  'star-8': '8-Zack-Stern',
  arrow: 'Pfeil',
  heart: 'Herz',
  cross: 'Kreuz',
  'speech-bubble': 'Sprechblase',
  chevron: 'Winkel',
  line: 'Linie',
};

export function buildVectorShapeObject(params: {
  id: string;
  shapeKind: VectorShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  lineStart?: { x: number; y: number };
  lineEnd?: { x: number; y: number };
  fillHex: string;
  strokeHex: string | null;
  strokeWidth: number;
  cornerRadius: number;
}): VectorObject {
  const { shapeKind, fillHex, strokeHex, strokeWidth, cornerRadius } = params;

  if (shapeKind === 'line') {
    const p0 = params.lineStart ?? { x: params.x, y: params.y + params.height };
    const p1 = params.lineEnd ?? { x: params.x + params.width, y: params.y };
    const minX = Math.min(p0.x, p1.x);
    const minY = Math.min(p0.y, p1.y);
    return {
      id: params.id,
      name: 'Linie',
      kind: 'path',
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.max(4, Math.round(Math.abs(p1.x - p0.x))),
      height: Math.max(4, Math.round(Math.abs(p1.y - p0.y))),
      rotationDeg: 0,
      fill: null,
      stroke: fillHex,
      strokeWidth: Math.max(2, strokeWidth),
      opacity: 1,
      cornerRadius: 0,
      points: [
        { x: Math.round(p0.x), y: Math.round(p0.y) },
        { x: Math.round(p1.x), y: Math.round(p1.y) },
      ],
      closed: false,
    };
  }

  const rx = Math.round(params.x);
  const ry = Math.round(params.y);
  const rw = Math.max(4, Math.round(params.width));
  const rh = Math.max(4, Math.round(params.height));

  if (shapeKind === 'rect' || shapeKind === 'ellipse') {
    return {
      id: params.id,
      name: SHAPE_LABELS[shapeKind],
      kind: shapeKind,
      x: rx,
      y: ry,
      width: rw,
      height: rh,
      rotationDeg: 0,
      fill: fillHex,
      stroke: strokeWidth > 0 ? strokeHex : null,
      strokeWidth,
      opacity: 1,
      cornerRadius: shapeKind === 'rect' ? cornerRadius : 0,
      closed: true,
    };
  }

  return {
    id: params.id,
    name: SHAPE_LABELS[shapeKind],
    kind: 'polygon',
    x: rx,
    y: ry,
    width: rw,
    height: rh,
    rotationDeg: 0,
    fill: fillHex,
    stroke: strokeWidth > 0 ? strokeHex : null,
    strokeWidth,
    opacity: 1,
    cornerRadius: 0,
    points: buildShapePoints(shapeKind, rx, ry, rw, rh),
    closed: true,
  };
}

export function getVectorObjectBounds(obj: VectorObject): Bounds {
  if ((obj.kind === 'path' || obj.kind === 'polygon') && obj.points && obj.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of obj.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(4, maxX - minX),
      height: Math.max(4, maxY - minY),
    };
  }
  return {
    x: obj.x,
    y: obj.y,
    width: Math.max(4, obj.width),
    height: Math.max(4, obj.height),
  };
}

export function hitTestVectorObject(obj: VectorObject, docX: number, docY: number, tolerance = 6): boolean {
  const b = getVectorObjectBounds(obj);
  if (
    docX < b.x - tolerance ||
    docX > b.x + b.width + tolerance ||
    docY < b.y - tolerance ||
    docY > b.y + b.height + tolerance
  ) {
    return false;
  }

  if (obj.kind === 'ellipse') {
    const rx = Math.max(1, b.width * 0.5) + tolerance;
    const ry = Math.max(1, b.height * 0.5) + tolerance;
    const cx = b.x + b.width * 0.5;
    const cy = b.y + b.height * 0.5;
    const nx = (docX - cx) / rx;
    const ny = (docY - cy) / ry;
    return nx * nx + ny * ny <= 1;
  }

  return true;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawVectorObject(ctx: CanvasRenderingContext2D, obj: VectorObject): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, obj.opacity));

  if (obj.kind === 'rect') {
    drawRoundedRectPath(ctx, obj.x, obj.y, obj.width, obj.height, obj.cornerRadius);
    if (obj.fill) {
      ctx.fillStyle = obj.fill;
      ctx.fill();
    }
    if (obj.stroke && obj.strokeWidth > 0) {
      ctx.strokeStyle = obj.stroke;
      ctx.lineWidth = obj.strokeWidth;
      ctx.stroke();
    }
  } else if (obj.kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      obj.x + obj.width * 0.5,
      obj.y + obj.height * 0.5,
      Math.max(1, obj.width * 0.5),
      Math.max(1, obj.height * 0.5),
      0,
      0,
      Math.PI * 2
    );
    if (obj.fill) {
      ctx.fillStyle = obj.fill;
      ctx.fill();
    }
    if (obj.stroke && obj.strokeWidth > 0) {
      ctx.strokeStyle = obj.stroke;
      ctx.lineWidth = obj.strokeWidth;
      ctx.stroke();
    }
  } else if (obj.kind === 'polygon' || obj.kind === 'path') {
    const pts = obj.points ?? [];
    if (pts.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1]!;
        const curr = pts[i]!;
        if (
          prev.outX !== undefined &&
          prev.outY !== undefined &&
          curr.inX !== undefined &&
          curr.inY !== undefined
        ) {
          ctx.bezierCurveTo(prev.outX, prev.outY, curr.inX, curr.inY, curr.x, curr.y);
        } else {
          ctx.lineTo(curr.x, curr.y);
        }
      }
      if (obj.closed) {
        ctx.closePath();
        if (obj.fill) {
          ctx.fillStyle = obj.fill;
          ctx.fill();
        }
      }
      if (obj.stroke && obj.strokeWidth > 0) {
        ctx.strokeStyle = obj.stroke;
        ctx.lineWidth = obj.strokeWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
  } else if (obj.kind === 'text') {
    const fontSize = obj.fontSize ?? 42;
    const fontWeight = obj.fontWeight ?? 600;
    const fontFamily = obj.fontFamily ?? 'Inter';
    ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
    ctx.textBaseline = 'top';
    const lines = (obj.text ?? 'Text').split('\n');
    const lineHeight = fontSize * 1.2;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';
      const ly = obj.y + i * lineHeight;
      if (obj.fill) {
        ctx.fillStyle = obj.fill;
        ctx.fillText(line, obj.x, ly);
      }
      if (obj.stroke && obj.strokeWidth > 0) {
        ctx.strokeStyle = obj.stroke;
        ctx.lineWidth = obj.strokeWidth;
        ctx.strokeText(line, obj.x, ly);
      }
    }
  }

  ctx.restore();
}

/**
 * Re-rasterizes a Vector / Text layer's VectorObjects into its TextureManager surface
 * so the WebGL2 compositor renders it sharply with all 27 blend modes.
 */
export function renderVectorLayerToSurface(layer: Layer, docWidth: number, docHeight: number): void {
  const surface = sharedTextureManager.ensureSurface(layer.id, docWidth, docHeight);
  surface.ctx.clearRect(0, 0, docWidth, docHeight);
  const objects = layer.vectorObjects ?? [];
  for (const obj of objects) {
    drawVectorObject(surface.ctx, obj);
  }
  sharedTextureManager.markDirty(layer.id);
}
