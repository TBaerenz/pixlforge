import type { Layer, VectorObject } from '../../types';
import { sharedTextureManager } from './TextureManager';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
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
