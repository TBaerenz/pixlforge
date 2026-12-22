import type { RGBAColor, SelectionState } from '../../types';

function pointInPolygon(x: number, y: number, pts: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i]!.x;
    const yi = pts[i]!.y;
    const xj = pts[j]!.x;
    const yj = pts[j]!.y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInSelection(sel: SelectionState | null, x: number, y: number): boolean {
  if (!sel) return true;
  if (x < sel.x || y < sel.y || x >= sel.x + sel.width || y >= sel.y + sel.height) {
    return false;
  }
  if (sel.shape === 'rect') return true;
  if (sel.shape === 'ellipse') {
    const rx = Math.max(1, sel.width * 0.5);
    const ry = Math.max(1, sel.height * 0.5);
    const dx = (x - (sel.x + rx)) / rx;
    const dy = (y - (sel.y + ry)) / ry;
    return dx * dx + dy * dy <= 1;
  }
  if (sel.shape === 'polygon' && sel.points && sel.points.length >= 3) {
    return pointInPolygon(x, y, sel.points);
  }
  if (sel.shape === 'mask' && sel.maskData && sel.maskWidth && sel.maskHeight) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= sel.maskWidth || iy >= sel.maskHeight) return false;
    return (sel.maskData[iy * sel.maskWidth + ix] ?? 0) > 127;
  }
  return true;
}

export function applySelectionClip(ctx: CanvasRenderingContext2D, sel: SelectionState | null): void {
  if (!sel) return;
  ctx.beginPath();
  if (sel.shape === 'rect' || sel.shape === 'mask') {
    ctx.rect(sel.x, sel.y, sel.width, sel.height);
  } else if (sel.shape === 'ellipse') {
    ctx.ellipse(
      sel.x + sel.width * 0.5,
      sel.y + sel.height * 0.5,
      Math.max(1, sel.width * 0.5),
      Math.max(1, sel.height * 0.5),
      0,
      0,
      Math.PI * 2
    );
  } else if (sel.shape === 'polygon' && sel.points && sel.points.length >= 3) {
    ctx.moveTo(sel.points[0]!.x, sel.points[0]!.y);
    for (let i = 1; i < sel.points.length; i++) {
      ctx.lineTo(sel.points[i]!.x, sel.points[i]!.y);
    }
    ctx.closePath();
  }
  ctx.clip();
}

export function floodFillSurface(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillColor: RGBAColor,
  tolerance: number,
  selection: SelectionState | null
): boolean {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return false;
  if (!isPointInSelection(selection, sx, sy)) return false;

  const img = ctx.getImageData(0, 0, width, height);
  const data = img.data;
  const startIdx = (sy * width + sx) * 4;
  const sr = data[startIdx]!;
  const sg = data[startIdx + 1]!;
  const sb = data[startIdx + 2]!;
  const sa = data[startIdx + 3]!;

  const fr = Math.round(fillColor.r);
  const fg = Math.round(fillColor.g);
  const fb = Math.round(fillColor.b);
  const fa = Math.round(fillColor.a * 255);

  if (Math.abs(sr - fr) <= 1 && Math.abs(sg - fg) <= 1 && Math.abs(sb - fb) <= 1 && Math.abs(sa - fa) <= 1) {
    return false;
  }

  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  let sp = 0;
  stack[sp++] = sy * width + sx;
  visited[sy * width + sx] = 1;

  const maxDist = tolerance * 1.75;

  while (sp > 0) {
    const pos = stack[--sp]!;
    const px = pos % width;
    const py = Math.floor(pos / width);
    const idx = pos * 4;

    data[idx] = fr;
    data[idx + 1] = fg;
    data[idx + 2] = fb;
    data[idx + 3] = fa;

    const neighbors = [
      px > 0 ? pos - 1 : -1,
      px + 1 < width ? pos + 1 : -1,
      py > 0 ? pos - width : -1,
      py + 1 < height ? pos + width : -1,
    ];

    for (const n of neighbors) {
      if (n < 0 || visited[n]) continue;
      visited[n] = 1;
      const nx = n % width;
      const ny = Math.floor(n / width);
      if (selection && !isPointInSelection(selection, nx, ny)) continue;
      const nIdx = n * 4;
      const dr = Math.abs(data[nIdx]! - sr);
      const dg = Math.abs(data[nIdx + 1]! - sg);
      const db = Math.abs(data[nIdx + 2]! - sb);
      const da = Math.abs(data[nIdx + 3]! - sa);
      if (Math.max(dr, dg, db, da) <= maxDist) {
        stack[sp++] = n;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return true;
}

export function magicWandSelect(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  startX: number,
  startY: number,
  tolerance: number
): SelectionState | null {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;

  const img = ctx.getImageData(0, 0, width, height);
  const data = img.data;
  const startIdx = (sy * width + sx) * 4;
  const sr = data[startIdx]!;
  const sg = data[startIdx + 1]!;
  const sb = data[startIdx + 2]!;
  const sa = data[startIdx + 3]!;

  const maskData = new Uint8Array(width * height);
  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  let sp = 0;
  stack[sp++] = sy * width + sx;
  visited[sy * width + sx] = 1;

  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  const maxDist = tolerance * 1.75;

  while (sp > 0) {
    const pos = stack[--sp]!;
    const px = pos % width;
    const py = Math.floor(pos / width);
    maskData[pos] = 255;

    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;

    const neighbors = [
      px > 0 ? pos - 1 : -1,
      px + 1 < width ? pos + 1 : -1,
      py > 0 ? pos - width : -1,
      py + 1 < height ? pos + width : -1,
    ];

    for (const n of neighbors) {
      if (n < 0 || visited[n]) continue;
      visited[n] = 1;
      const nIdx = n * 4;
      const dr = Math.abs(data[nIdx]! - sr);
      const dg = Math.abs(data[nIdx + 1]! - sg);
      const db = Math.abs(data[nIdx + 2]! - sb);
      const da = Math.abs(data[nIdx + 3]! - sa);
      if (Math.max(dr, dg, db, da) <= maxDist) {
        stack[sp++] = n;
      }
    }
  }

  return {
    shape: 'mask',
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX + 1),
    height: Math.max(1, maxY - minY + 1),
    maskData,
    maskWidth: width,
    maskHeight: height,
  };
}

export function applyCloneDab(
  ctx: CanvasRenderingContext2D,
  srcX: number,
  srcY: number,
  dstX: number,
  dstY: number,
  radius: number,
  opacity: number
): void {
  const r = Math.max(2, Math.round(radius));
  const sx = Math.round(srcX - r);
  const sy = Math.round(srcY - r);
  const dx = Math.round(dstX - r);
  const dy = Math.round(dstY - r);
  const size = r * 2;
  if (sx < 0 || sy < 0 || sx + size > ctx.canvas.width || sy + size > ctx.canvas.height) return;

  ctx.save();
  ctx.beginPath();
  ctx.arc(dstX, dstY, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = opacity;
  ctx.drawImage(ctx.canvas, sx, sy, size, size, dx, dy, size, size);
  ctx.restore();
}

export function applyHealingDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  opacity: number
): void {
  const r = Math.max(3, Math.round(radius));
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const ringR = Math.min(r + 6, r * 1.45);
  let sumR = 0, sumG = 0, sumB = 0, count = 0;

  for (let a = 0; a < 8; a++) {
    const angle = (a / 8) * Math.PI * 2;
    const px = Math.max(0, Math.min(w - 1, Math.round(x + Math.cos(angle) * ringR)));
    const py = Math.max(0, Math.min(h - 1, Math.round(y + Math.sin(angle) * ringR)));
    const p = ctx.getImageData(px, py, 1, 1).data;
    if ((p[3] ?? 0) > 10) {
      sumR += p[0]!;
      sumG += p[1]!;
      sumB += p[2]!;
      count++;
    }
  }
  if (count === 0) return;

  const avgR = Math.round(sumR / count);
  const avgG = Math.round(sumG / count);
  const avgB = Math.round(sumB / count);

  ctx.save();
  const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  grad.addColorStop(0, `rgba(${avgR}, ${avgG}, ${avgB}, ${Math.min(0.85, opacity)})`);
  grad.addColorStop(1, `rgba(${avgR}, ${avgG}, ${avgB}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function applySmudgeDab(
  ctx: CanvasRenderingContext2D,
  prevX: number,
  prevY: number,
  currX: number,
  currY: number,
  radius: number,
  strength: number
): void {
  const r = Math.max(2, Math.round(radius));
  const size = r * 2;
  const sx = Math.max(0, Math.min(ctx.canvas.width - size, Math.round(prevX - r)));
  const sy = Math.max(0, Math.min(ctx.canvas.height - size, Math.round(prevY - r)));
  if (size <= 0 || ctx.canvas.width < size || ctx.canvas.height < size) return;

  ctx.save();
  ctx.beginPath();
  ctx.arc(currX, currY, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = Math.max(0.15, Math.min(0.8, strength));
  ctx.drawImage(ctx.canvas, sx, sy, size, size, currX - r, currY - r, size, size);
  ctx.restore();
}

export function applyDodgeDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  opacity: number,
  burn = false
): void {
  const r = Math.max(2, radius);
  ctx.save();
  ctx.globalCompositeOperation = burn ? 'multiply' : 'lighter';
  const color = burn ? 'rgba(40, 40, 40,' : 'rgba(255, 255, 255,';
  const alpha = Math.min(0.28, opacity * 0.28);
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `${color} ${alpha})`);
  grad.addColorStop(1, `${color} 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function stampCalligraphyDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nibWidth: number,
  angleDeg: number,
  thicknessPct: number,
  color: RGBAColor,
  alpha: number,
  selection: SelectionState | null
): void {
  const rx = Math.max(1, nibWidth * 0.5);
  const ry = Math.max(0.6, rx * Math.max(0.05, Math.min(1, thicknessPct / 100)));
  const rad = (angleDeg * Math.PI) / 180;

  ctx.save();
  if (selection) {
    applySelectionClip(ctx, selection);
  }
  ctx.translate(x, y);
  ctx.rotate(rad);
  ctx.fillStyle = `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawCalligraphySegment(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number; pressure: number },
  to: { x: number; y: number; pressure: number },
  nibWidth: number,
  angleDeg: number,
  thicknessPct: number,
  color: RGBAColor,
  opacityPct: number,
  pressureSize: boolean,
  selection: SelectionState | null
): void {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const minStep = Math.max(0.5, nibWidth * 0.045);
  const steps = Math.max(1, Math.ceil(dist / Math.min(2, minStep)));
  const baseAlpha = Math.max(0.02, Math.min(1, (opacityPct / 100) * color.a));
  // Lower per-dab alpha slightly when steps overlap heavily only if translucent
  const stepAlpha = baseAlpha >= 0.98 ? 1 : Math.min(1, baseAlpha * 0.35 + 0.05);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const p = from.pressure + (to.pressure - from.pressure) * t;
    const w = pressureSize ? Math.max(1.5, nibWidth * (0.35 + 0.65 * p)) : nibWidth;
    stampCalligraphyDab(ctx, x, y, w, angleDeg, thicknessPct, color, stepAlpha, selection);
  }
}
