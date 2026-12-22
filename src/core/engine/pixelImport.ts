import { hexToRgba } from '../math/color';
import { PIXEL_MASK_PALETTE_25 } from './pixelMaskOps';

export type PixelSampleMode = 'nearest' | 'majority' | 'average';

export interface PixelGridDetection {
  detectedGridW: number;
  detectedGridH: number;
  blockSize: number;
  confidence: number;
  isUpscaledPixelArt: boolean;
}

export interface LoadedPixelSource {
  fileName: string;
  suggestedLayerName: string;
  kind: 'image' | 'pixel-json' | 'pixel-grid-text';
  sourceWidth: number;
  sourceHeight: number;
  canvas: HTMLCanvasElement;
  detection: PixelGridDetection;
}

const MAX_MASK_DIM = 2048;

function clampDim(v: number): number {
  return Math.max(1, Math.min(MAX_MASK_DIM, Math.round(v)));
}

function parseColorToken(token: unknown): [number, number, number, number] {
  if (token === null || token === undefined) return [0, 0, 0, 0];
  if (typeof token === 'string') {
    const trimmed = token.trim();
    if (
      trimmed === '' ||
      trimmed === '.' ||
      trimmed === '-' ||
      trimmed === '_' ||
      trimmed.toLowerCase() === 'transparent' ||
      trimmed.toLowerCase() === 'none'
    ) {
      return [0, 0, 0, 0];
    }
    const rgbaMatch = trimmed.match(/^rgba?\(([^)]+)\)$/i);
    if (rgbaMatch && rgbaMatch[1]) {
      const parts = rgbaMatch[1].split(',').map((p) => parseFloat(p.trim()));
      const r = Math.max(0, Math.min(255, Math.round(parts[0] ?? 0)));
      const g = Math.max(0, Math.min(255, Math.round(parts[1] ?? 0)));
      const b = Math.max(0, Math.min(255, Math.round(parts[2] ?? 0)));
      const a = parts[3] !== undefined ? Math.max(0, Math.min(255, Math.round(parts[3] * 255))) : 255;
      return [r, g, b, a];
    }
    if (/^#?[0-9a-f]{8}$/i.test(trimmed)) {
      const clean = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      const a = parseInt(clean.slice(6, 8), 16);
      return [r, g, b, a];
    }
    const rgba = hexToRgba(trimmed, 1);
    return [rgba.r, rgba.g, rgba.b, 255];
  }
  return [0, 0, 0, 0];
}

function pixelsMatch(
  data: Uint8ClampedArray,
  idxA: number,
  idxB: number,
  tol = 12
): boolean {
  const aa = data[idxA + 3] ?? 0;
  const ab = data[idxB + 3] ?? 0;
  if (aa <= 16 && ab <= 16) return true;
  if (Math.abs(aa - ab) > tol * 2) return false;
  return (
    Math.abs((data[idxA] ?? 0) - (data[idxB] ?? 0)) <= tol &&
    Math.abs((data[idxA + 1] ?? 0) - (data[idxB + 1] ?? 0)) <= tol &&
    Math.abs((data[idxA + 2] ?? 0) - (data[idxB + 2] ?? 0)) <= tol
  );
}

/**
 * Analyzes a decoded image to detect whether it is internally upscaled pixel art
 * (e.g. a 640x640 PNG made of crisp 20x20 uniform color blocks representing 32x32 pixels).
 */
export function detectPixelGrid(imageData: ImageData): PixelGridDetection {
  const w = imageData.width;
  const h = imageData.height;
  const data = imageData.data;

  // Small images are already native 1:1 pixel art
  if (w <= 128 && h <= 128) {
    return {
      detectedGridW: w,
      detectedGridH: h,
      blockSize: 1,
      confidence: 1,
      isUpscaledPixelArt: false,
    };
  }

  // Test candidate block sizes that divide both dimensions cleanly (largest first after scoring)
  const maxBlock = Math.min(64, Math.floor(Math.min(w, h) / 4));
  let bestBlock = 1;
  let bestConsistency = 0;

  // Collect exact divisors shared by width and height
  const candidates: number[] = [];
  for (let b = 2; b <= maxBlock; b++) {
    if (w % b === 0 && h % b === 0) {
      candidates.push(b);
    }
  }

  // Score each candidate from largest to smallest so we find the true pixel unit
  for (let i = candidates.length - 1; i >= 0; i--) {
    const b = candidates[i]!;
    const gw = w / b;
    const gh = h / b;
    // Skip overly tiny grids unless exact
    if (gw < 4 || gh < 4) continue;

    const stepX = Math.max(1, Math.floor(gw / 32));
    const stepY = Math.max(1, Math.floor(gh / 32));

    let checked = 0;
    let matched = 0;
    let hasVariance = false;
    let firstIdx = -1;

    // Sample interior pixels against each block's center pixel
    const offA = Math.max(0, Math.floor(b * 0.25));
    const offB = Math.min(b - 1, Math.floor(b * 0.75));
    const centerOff = Math.floor(b * 0.5);

    for (let by = 0; by < gh; by += stepY) {
      for (let bx = 0; bx < gw; bx += stepX) {
        const cx = bx * b + centerOff;
        const cy = by * b + centerOff;
        const cIdx = (cy * w + cx) * 4;

        if (firstIdx === -1) {
          firstIdx = cIdx;
        } else if (!hasVariance && !pixelsMatch(data, firstIdx, cIdx, 14)) {
          hasVariance = true;
        }

        const corners: ReadonlyArray<[number, number]> = [
          [bx * b + offA, by * b + offA],
          [bx * b + offB, by * b + offA],
          [bx * b + offA, by * b + offB],
          [bx * b + offB, by * b + offB],
        ];
        for (const [px, py] of corners) {
          const pIdx = (py * w + px) * 4;
          checked++;
          if (pixelsMatch(data, cIdx, pIdx, 12)) {
            matched++;
          }
        }
      }
    }

    if (checked === 0 || !hasVariance) continue;
    const consistency = matched / checked;

    if (consistency >= 0.94) {
      bestBlock = b;
      bestConsistency = consistency;
      break;
    }
    if (consistency > bestConsistency) {
      bestConsistency = consistency;
      bestBlock = b;
    }
  }

  if (bestBlock >= 2 && bestConsistency >= 0.94) {
    return {
      detectedGridW: Math.max(1, Math.round(w / bestBlock)),
      detectedGridH: Math.max(1, Math.round(h / bestBlock)),
      blockSize: bestBlock,
      confidence: bestConsistency,
      isUpscaledPixelArt: true,
    };
  }

  // Fallback heuristic: measure dominant horizontal run length (catches non-exact resized pixel art)
  const runCounts = new Map<number, number>();
  const rowStep = Math.max(1, Math.floor(h / 24));
  for (let y = 0; y < h; y += rowStep) {
    let runLen = 1;
    let prevIdx = y * w * 4;
    for (let x = 1; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (pixelsMatch(data, prevIdx, idx, 14)) {
        runLen++;
      } else {
        if (runLen >= 2 && runLen <= 48) {
          runCounts.set(runLen, (runCounts.get(runLen) ?? 0) + 1);
        }
        runLen = 1;
        prevIdx = idx;
      }
    }
  }

  let modeLen = 0;
  let modeHits = 0;
  let totalRuns = 0;
  for (const [len, count] of runCounts.entries()) {
    totalRuns += count;
    if (count > modeHits) {
      modeHits = count;
      modeLen = len;
    }
  }

  if (modeLen >= 2 && totalRuns >= 12 && modeHits / totalRuns >= 0.35) {
    return {
      detectedGridW: clampDim(w / modeLen),
      detectedGridH: clampDim(h / modeLen),
      blockSize: modeLen,
      confidence: Math.min(0.9, modeHits / totalRuns),
      isUpscaledPixelArt: true,
    };
  }

  return {
    detectedGridW: clampDim(w),
    detectedGridH: clampDim(h),
    blockSize: 1,
    confidence: 0,
    isUpscaledPixelArt: false,
  };
}

function buildCanvasFromImageData(img: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(img, 0, 0);
  }
  return c;
}

function parsePixelJson(text: string): ImageData {
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Ungültige Pixel-JSON-Datei.');
  }
  const obj = parsed as Record<string, unknown>;

  // Case 1: 2D array in pixels
  if (Array.isArray(obj.pixels) && Array.isArray(obj.pixels[0])) {
    const rows = obj.pixels as unknown[][];
    const height = clampDim(rows.length);
    const width = clampDim(
      rows.reduce((max, row) => Math.max(max, Array.isArray(row) ? row.length : 0), 1)
    );
    const out = new ImageData(width, height);
    for (let y = 0; y < height; y++) {
      const row = rows[y];
      if (!Array.isArray(row)) continue;
      for (let x = 0; x < width; x++) {
        const [r, g, b, a] = parseColorToken(row[x]);
        const idx = (y * width + x) * 4;
        out.data[idx] = r;
        out.data[idx + 1] = g;
        out.data[idx + 2] = b;
        out.data[idx + 3] = a;
      }
    }
    return out;
  }

  // Case 2: flat array pixels with width/height
  if (typeof obj.width === 'number' && typeof obj.height === 'number' && Array.isArray(obj.pixels)) {
    const width = clampDim(obj.width);
    const height = clampDim(obj.height);
    const out = new ImageData(width, height);
    const pixels = obj.pixels;
    for (let i = 0; i < width * height && i < pixels.length; i++) {
      const [r, g, b, a] = parseColorToken(pixels[i]);
      const idx = i * 4;
      out.data[idx] = r;
      out.data[idx + 1] = g;
      out.data[idx + 2] = b;
      out.data[idx + 3] = a;
    }
    return out;
  }

  // Case 3: indexed palette + indices
  if (
    typeof obj.width === 'number' &&
    typeof obj.height === 'number' &&
    Array.isArray(obj.palette) &&
    Array.isArray(obj.indices)
  ) {
    const width = clampDim(obj.width);
    const height = clampDim(obj.height);
    const pal = obj.palette.map((c) => parseColorToken(c));
    const flatIdx = Array.isArray(obj.indices[0])
      ? (obj.indices as unknown[][]).flat()
      : obj.indices;
    const out = new ImageData(width, height);
    for (let i = 0; i < width * height && i < flatIdx.length; i++) {
      const pIdx = Number(flatIdx[i]);
      const color = Number.isInteger(pIdx) && pIdx >= 0 ? pal[pIdx] : undefined;
      if (color) {
        const idx = i * 4;
        out.data[idx] = color[0];
        out.data[idx + 1] = color[1];
        out.data[idx + 2] = color[2];
        out.data[idx + 3] = color[3];
      }
    }
    return out;
  }

  throw new Error('JSON enthält kein unterstütztes Pixelraster (width, height, pixels).');
}

function parsePixelTextGrid(text: string): ImageData {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('//') && !l.startsWith(';'));
  if (lines.length === 0) {
    throw new Error('Die Pixeldatei ist leer.');
  }
  const rows = lines.map((l) => l.split(/[\s,;]+/).filter(Boolean));
  const height = clampDim(rows.length);
  const width = clampDim(rows.reduce((max, r) => Math.max(max, r.length), 1));
  const out = new ImageData(width, height);
  for (let y = 0; y < height; y++) {
    const row = rows[y];
    if (!row) continue;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = parseColorToken(row[x]);
      const idx = (y * width + x) * 4;
      out.data[idx] = r;
      out.data[idx + 1] = g;
      out.data[idx + 2] = b;
      out.data[idx + 3] = a;
    }
  }
  return out;
}

export async function loadPixelSourceFile(file: File): Promise<LoadedPixelSource> {
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'Pixelmaske';

  if (lower.endsWith('.json') || lower.endsWith('.pxm')) {
    const text = await file.text();
    const imgData = parsePixelJson(text);
    const canvas = buildCanvasFromImageData(imgData);
    return {
      fileName: file.name,
      suggestedLayerName: baseName,
      kind: 'pixel-json',
      sourceWidth: imgData.width,
      sourceHeight: imgData.height,
      canvas,
      detection: {
        detectedGridW: imgData.width,
        detectedGridH: imgData.height,
        blockSize: 1,
        confidence: 1,
        isUpscaledPixelArt: false,
      },
    };
  }

  if (lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.hex')) {
    const text = await file.text();
    const imgData = parsePixelTextGrid(text);
    const canvas = buildCanvasFromImageData(imgData);
    return {
      fileName: file.name,
      suggestedLayerName: baseName,
      kind: 'pixel-grid-text',
      sourceWidth: imgData.width,
      sourceHeight: imgData.height,
      canvas,
      detection: {
        detectedGridW: imgData.width,
        detectedGridH: imgData.height,
        blockSize: 1,
        confidence: 1,
        isUpscaledPixelArt: false,
      },
    };
  }

  // Standard raster / vector image file (PNG, JPEG, WebP, GIF, BMP, ICO, SVG)
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, bitmap.width);
    canvas.height = Math.max(1, bitmap.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('2D-Kontext konnte nicht erstellt werden.');
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, 0, 0);

    // Run pixel-grid detection on a safely sized snapshot (max 2048px sample)
    const sampleScale = Math.min(1, 2048 / Math.max(canvas.width, canvas.height));
    let detection: PixelGridDetection;
    if (sampleScale < 1) {
      const sw = Math.max(1, Math.round(canvas.width * sampleScale));
      const sh = Math.max(1, Math.round(canvas.height * sampleScale));
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = sw;
      sampleCanvas.height = sh;
      const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (sctx) {
        sctx.imageSmoothingEnabled = false;
        sctx.drawImage(canvas, 0, 0, sw, sh);
        const det = detectPixelGrid(sctx.getImageData(0, 0, sw, sh));
        detection = {
          ...det,
          detectedGridW: det.isUpscaledPixelArt
            ? clampDim(det.detectedGridW / sampleScale)
            : clampDim(canvas.width),
          detectedGridH: det.isUpscaledPixelArt
            ? clampDim(det.detectedGridH / sampleScale)
            : clampDim(canvas.height),
        };
      } else {
        detection = {
          detectedGridW: clampDim(canvas.width),
          detectedGridH: clampDim(canvas.height),
          blockSize: 1,
          confidence: 0,
          isUpscaledPixelArt: false,
        };
      }
    } else {
      detection = detectPixelGrid(ctx.getImageData(0, 0, canvas.width, canvas.height));
    }

    return {
      fileName: file.name,
      suggestedLayerName: baseName,
      kind: 'image',
      sourceWidth: canvas.width,
      sourceHeight: canvas.height,
      canvas,
      detection,
    };
  } finally {
    bitmap.close();
  }
}

const PALETTE_25_RGB: ReadonlyArray<[number, number, number]> = PIXEL_MASK_PALETTE_25.map((hex) => {
  const c = hexToRgba(hex, 1);
  return [c.r, c.g, c.b];
});

function snapColorToPalette25(r: number, g: number, b: number): [number, number, number] {
  let best: [number, number, number] = PALETTE_25_RGB[0]!;
  let bestDist = Infinity;
  for (const cand of PALETTE_25_RGB) {
    const dr = r - cand[0];
    const dg = g - cand[1];
    const db = b - cand[2];
    const d = dr * dr + dg * dg + db * db;
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return best;
}

export function resampleToPixelMask(
  srcCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number,
  mode: PixelSampleMode,
  snapToPalette25: boolean
): ImageData {
  const tw = clampDim(targetW);
  const th = clampDim(targetH);
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;

  const out = new ImageData(tw, th);
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) return out;

  if (mode === 'nearest' && !snapToPalette25) {
    const tmp = document.createElement('canvas');
    tmp.width = tw;
    tmp.height = th;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    if (tctx) {
      tctx.imageSmoothingEnabled = false;
      tctx.drawImage(srcCanvas, 0, 0, sw, sh, 0, 0, tw, th);
      return tctx.getImageData(0, 0, tw, th);
    }
  }

  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;
  const dst = out.data;

  for (let ty = 0; ty < th; ty++) {
    const y0 = Math.floor((ty * sh) / th);
    const y1 = Math.max(y0 + 1, Math.floor(((ty + 1) * sh) / th));
    for (let tx = 0; tx < tw; tx++) {
      const x0 = Math.floor((tx * sw) / tw);
      const x1 = Math.max(x0 + 1, Math.floor(((tx + 1) * sw) / tw));

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (mode === 'nearest') {
        const cx = Math.min(sw - 1, Math.floor(((tx + 0.5) * sw) / tw));
        const cy = Math.min(sh - 1, Math.floor(((ty + 0.5) * sh) / th));
        const idx = (cy * sw + cx) * 4;
        r = srcData[idx] ?? 0;
        g = srcData[idx + 1] ?? 0;
        b = srcData[idx + 2] ?? 0;
        a = srcData[idx + 3] ?? 0;
      } else if (mode === 'average') {
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumA = 0;
        let count = 0;
        const stepX = Math.max(1, Math.floor((x1 - x0) / 8));
        const stepY = Math.max(1, Math.floor((y1 - y0) / 8));
        for (let py = y0; py < y1; py += stepY) {
          for (let px = x0; px < x1; px += stepX) {
            const idx = (py * sw + px) * 4;
            const pa = (srcData[idx + 3] ?? 0) / 255;
            sumR += (srcData[idx] ?? 0) * pa;
            sumG += (srcData[idx + 1] ?? 0) * pa;
            sumB += (srcData[idx + 2] ?? 0) * pa;
            sumA += pa;
            count++;
          }
        }
        if (sumA > 0.001 && count > 0) {
          r = Math.round(sumR / sumA);
          g = Math.round(sumG / sumA);
          b = Math.round(sumB / sumA);
          a = Math.round((sumA / count) * 255);
        }
      } else {
        // Majority (mode) color inside cell — ideal for compressed / slightly blurred pixel art
        const bins = new Map<number, { count: number; sumR: number; sumG: number; sumB: number; sumA: number }>();
        const stepX = Math.max(1, Math.floor((x1 - x0) / 8));
        const stepY = Math.max(1, Math.floor((y1 - y0) / 8));
        for (let py = y0; py < y1; py += stepY) {
          for (let px = x0; px < x1; px += stepX) {
            const idx = (py * sw + px) * 4;
            const pr = srcData[idx] ?? 0;
            const pg = srcData[idx + 1] ?? 0;
            const pb = srcData[idx + 2] ?? 0;
            const pa = srcData[idx + 3] ?? 0;
            const key =
              pa < 32
                ? -1
                : ((pr >> 3) << 10) | ((pg >> 3) << 5) | (pb >> 3);
            const existing = bins.get(key);
            if (existing) {
              existing.count++;
              existing.sumR += pr;
              existing.sumG += pg;
              existing.sumB += pb;
              existing.sumA += pa;
            } else {
              bins.set(key, { count: 1, sumR: pr, sumG: pg, sumB: pb, sumA: pa });
            }
          }
        }
        let bestKey = -1;
        let bestEntry: { count: number; sumR: number; sumG: number; sumB: number; sumA: number } | null = null;
        for (const [k, entry] of bins.entries()) {
          if (!bestEntry || entry.count > bestEntry.count) {
            bestEntry = entry;
            bestKey = k;
          }
        }
        if (bestEntry && bestKey !== -1) {
          r = Math.round(bestEntry.sumR / bestEntry.count);
          g = Math.round(bestEntry.sumG / bestEntry.count);
          b = Math.round(bestEntry.sumB / bestEntry.count);
          a = bestEntry.sumA / bestEntry.count >= 128 ? 255 : Math.round(bestEntry.sumA / bestEntry.count);
        }
      }

      const dIdx = (ty * tw + tx) * 4;
      if (a < 16) {
        dst[dIdx] = 0;
        dst[dIdx + 1] = 0;
        dst[dIdx + 2] = 0;
        dst[dIdx + 3] = 0;
      } else {
        if (snapToPalette25) {
          const snapped = snapColorToPalette25(r, g, b);
          r = snapped[0];
          g = snapped[1];
          b = snapped[2];
        }
        dst[dIdx] = r;
        dst[dIdx + 1] = g;
        dst[dIdx + 2] = b;
        dst[dIdx + 3] = a;
      }
    }
  }

  return out;
}
