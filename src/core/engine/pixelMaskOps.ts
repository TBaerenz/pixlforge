import type { PixelMaskResizeAnchor, PixelMaskResizeMode, VectorShapeKind } from '../../types';

export const PIXEL_MASK_PALETTE_25: ReadonlyArray<string> = [
  // Row 1: Neutrals
  '#000000', '#3F3F46', '#71717A', '#D4D4D8', '#FFFFFF',
  // Row 2: Warm Reds & Oranges
  '#7F1D1D', '#EF4444', '#FB7185', '#F97316', '#FDBA74',
  // Row 3: Yellows & Greens
  '#CA8A04', '#FACC15', '#84CC16', '#22C55E', '#15803D',
  // Row 4: Teals & Blues
  '#0D9488', '#06B6D4', '#38BDF8', '#3B82F6', '#1D4ED8',
  // Row 5: Indigos, Purples & Pinks
  '#4F46E5', '#8B5CF6', '#C084FC', '#EC4899', '#92400E',
];

export interface PixelMaskRect {
  x: number;
  y: number;
  width: number;
  height: number;
  cellSize: number;
}

/**
 * Computes the centered document-space rectangle for a Pixelmaske so that every
 * pixel cell is strictly square (1:1 aspect ratio), regardless of document aspect ratio.
 */
export function getPixelMaskDocRect(
  docWidth: number,
  docHeight: number,
  gridWidth: number,
  gridHeight: number
): PixelMaskRect {
  const gw = Math.max(1, gridWidth);
  const gh = Math.max(1, gridHeight);
  const dw = Math.max(1, docWidth);
  const dh = Math.max(1, docHeight);
  const cellSize = Math.min(dw / gw, dh / gh);
  const width = gw * cellSize;
  const height = gh * cellSize;
  return {
    x: (dw - width) * 0.5,
    y: (dh - height) * 0.5,
    width,
    height,
    cellSize,
  };
}

export function computeAnchorOffset(
  oldW: number,
  oldH: number,
  newW: number,
  newH: number,
  anchor: PixelMaskResizeAnchor
): { offsetX: number; offsetY: number } {
  const dw = newW - oldW;
  const dh = newH - oldH;

  let offsetX = Math.round(dw / 2);
  let offsetY = Math.round(dh / 2);

  if (anchor.includes('left')) offsetX = 0;
  else if (anchor.includes('right')) offsetX = dw;

  if (anchor.includes('top')) offsetY = 0;
  else if (anchor.includes('bottom')) offsetY = dh;

  return { offsetX, offsetY };
}

export function renderResizedPixelMask(
  srcCanvas: HTMLCanvasElement,
  newW: number,
  newH: number,
  mode: PixelMaskResizeMode,
  offsetX: number,
  offsetY: number
): HTMLCanvasElement {
  const cw = Math.max(1, Math.min(2048, Math.round(newW)));
  const ch = Math.max(1, Math.min(2048, Math.round(newH)));
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cw, ch);

  if (mode === 'scale') {
    ctx.drawImage(srcCanvas, 0, 0, srcCanvas.width, srcCanvas.height, 0, 0, cw, ch);
  } else {
    ctx.drawImage(srcCanvas, Math.round(offsetX), Math.round(offsetY));
  }
  return out;
}

export function stampPixelBrushCell(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  size: number,
  colorHex: string,
  erase: boolean
): void {
  const s = Math.max(1, Math.round(size));
  const half = Math.floor((s - 1) / 2);
  const startX = Math.floor(gx) - half;
  const startY = Math.floor(gy) - half;

  if (erase) {
    ctx.clearRect(startX, startY, s, s);
  } else {
    ctx.fillStyle = colorHex;
    ctx.fillRect(startX, startY, s, s);
  }
}

export function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  colorHex: string,
  erase: boolean
): void {
  let ix0 = Math.floor(x0);
  let iy0 = Math.floor(y0);
  const ix1 = Math.floor(x1);
  const iy1 = Math.floor(y1);

  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  for (let guard = 0; guard < 10000; guard++) {
    stampPixelBrushCell(ctx, ix0, iy0, size, colorHex, erase);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function pointInPolygonInt(px: number, py: number, pts: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i]!.x;
    const yi = pts[i]!.y;
    const xj = pts[j]!.x;
    const yj = pts[j]!.y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function rasterizePixelShape(
  ctx: CanvasRenderingContext2D,
  kind: VectorShapeKind,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  colorHex: string,
  filled: boolean,
  erase: boolean,
  strokeWidth = 1
): void {
  const minX = Math.floor(Math.min(x0, x1));
  const minY = Math.floor(Math.min(y0, y1));
  const maxX = Math.floor(Math.max(x0, x1));
  const maxY = Math.floor(Math.max(y0, y1));
  const w = Math.max(1, maxX - minX + 1);
  const h = Math.max(1, maxY - minY + 1);
  const sw = Math.max(1, Math.round(strokeWidth));

  const put = (px: number, py: number) => {
    if (erase) {
      ctx.clearRect(px, py, 1, 1);
    } else {
      ctx.fillStyle = colorHex;
      ctx.fillRect(px, py, 1, 1);
    }
  };

  if (kind === 'rect') {
    if (filled) {
      if (erase) ctx.clearRect(minX, minY, w, h);
      else {
        ctx.fillStyle = colorHex;
        ctx.fillRect(minX, minY, w, h);
      }
    } else {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const onEdge =
            x < minX + sw || x > maxX - sw || y < minY + sw || y > maxY - sw;
          if (onEdge) put(x, y);
        }
      }
    }
    return;
  }

  if (kind === 'ellipse') {
    const cx = minX + (w - 1) * 0.5;
    const cy = minY + (h - 1) * 0.5;
    const rx = Math.max(0.5, w * 0.5);
    const ry = Math.max(0.5, h * 0.5);
    const irx = Math.max(0, rx - sw);
    const iry = Math.max(0, ry - sw);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const outer = dx * dx + dy * dy <= 1.0;
        if (!outer) continue;
        if (filled || irx <= 0.1 || iry <= 0.1) {
          put(x, y);
        } else {
          const idx = (x - cx) / irx;
          const idy = (y - cy) / iry;
          if (idx * idx + idy * idy > 1.0) put(x, y);
        }
      }
    }
    return;
  }

  // Polygon (regular hexagon fitted to bounding box)
  const cx = minX + (w - 1) * 0.5;
  const cy = minY + (h - 1) * 0.5;
  const radX = w * 0.5;
  const radY = h * 0.5;
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + Math.cos(a) * radX, y: cy + Math.sin(a) * radY };
  });

  if (filled) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (pointInPolygonInt(x, y, pts)) put(x, y);
      }
    }
  } else {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      drawPixelLine(ctx, Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y), sw, colorHex, erase);
    }
  }
}
