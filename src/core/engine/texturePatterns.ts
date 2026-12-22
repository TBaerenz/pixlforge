import type { SelectionState, TexturePresetId } from '../../types';
import { applySelectionClip } from './rasterOps';

export interface TexturePresetMeta {
  id: Exclude<TexturePresetId, 'custom'>;
  label: string;
}

export const TEXTURE_PRESETS: ReadonlyArray<TexturePresetMeta> = [
  { id: 'dots', label: 'Punktraster' },
  { id: 'wood', label: 'Holz' },
  { id: 'stone', label: 'Stein' },
  { id: 'brick', label: 'Ziegel' },
  { id: 'grid', label: 'Karo / Netz' },
  { id: 'waves', label: 'Wellen' },
  { id: 'marble', label: 'Marmor' },
  { id: 'stars', label: 'Sterne' },
];

const patternCanvasCache = new Map<string, HTMLCanvasElement>();
const previewDataUrlCache = new Map<string, string>();
let customTextureCanvas: HTMLCanvasElement | null = null;
let customTextureUrl: string | null = null;

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildProceduralTexture(preset: Exclude<TexturePresetId, 'custom'>): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (preset === 'dots') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, size, size);
    const step = 16;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const offsetX = (y / step) % 2 === 0 ? 0 : step * 0.5;
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc((x + offsetX) % size, y + step * 0.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc((x + offsetX) % size - 1, y + step * 0.5 - 1, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  }

  if (preset === 'wood') {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wave = Math.sin((y / size) * Math.PI * 6 + Math.sin((x / size) * Math.PI * 2) * 1.6);
        const grain = Math.sin(y * 0.8 + wave * 4.5) * 0.5 + 0.5;
        const fine = (hash2d(x, y * 0.25) - 0.5) * 0.14;
        const t = Math.max(0, Math.min(1, grain * 0.8 + 0.1 + fine));
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.round(92 + t * 88);
        img.data[idx + 1] = Math.round(58 + t * 56);
        img.data[idx + 2] = Math.round(32 + t * 32);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  if (preset === 'stone') {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const coarse = hash2d(Math.floor(x / 4), Math.floor(y / 4));
        const med = hash2d(Math.floor(x / 2), Math.floor(y / 2));
        const fine = hash2d(x, y);
        const v = coarse * 0.5 + med * 0.3 + fine * 0.2;
        const base = Math.round(96 + v * 92);
        const idx = (y * size + x) * 4;
        img.data[idx] = base;
        img.data[idx + 1] = Math.round(base * 0.99);
        img.data[idx + 2] = Math.round(base * 0.95);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  if (preset === 'brick') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, size, size);
    const brickH = 16;
    const brickW = 32;
    const mortar = 2;
    for (let row = 0; row < size / brickH; row++) {
      const offset = row % 2 === 0 ? 0 : brickW * 0.5;
      for (let col = -1; col <= size / brickW; col++) {
        const bx = col * brickW + offset + mortar;
        const by = row * brickH + mortar;
        const shade = Math.round(hash2d(col + row * 7, row) * 38);
        ctx.fillStyle = `rgb(${155 + shade}, ${72 + Math.round(shade * 0.45)}, ${58 + Math.round(shade * 0.35)})`;
        ctx.fillRect(bx, by, brickW - mortar * 2, brickH - mortar * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(bx, by, brickW - mortar * 2, 2);
      }
    }
    return canvas;
  }

  if (preset === 'grid') {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, size, size);
    const step = 16;
    ctx.strokeStyle = 'rgba(228,228,231,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i + 0.5, 0);
      ctx.lineTo(i + 0.5, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i + 0.5);
      ctx.lineTo(size, i + 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(96,165,250,0.45)';
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += step * 2) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    return canvas;
  }

  if (preset === 'waves') {
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < 8; row++) {
      const yBase = row * 16;
      ctx.strokeStyle = row % 2 === 0 ? '#38bdf8' : '#7dd3fc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 4) {
        const y = yBase + 8 + Math.sin((x / size) * Math.PI * 4) * 5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    return canvas;
  }

  if (preset === 'marble') {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n1 = Math.sin((x / size) * Math.PI * 2 + (y / size) * Math.PI * 2);
        const n2 = Math.cos((x / size) * Math.PI * 6 - (y / size) * Math.PI * 4) * 0.45;
        const vein = Math.abs(Math.sin((x / size) * Math.PI * 4 + n1 * 1.4 + n2));
        const t = Math.pow(vein, 0.32);
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.round(118 + t * 124);
        img.data[idx + 1] = Math.round(122 + t * 122);
        img.data[idx + 2] = Math.round(132 + t * 116);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // stars
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(0, 0, size, size);
  const drawMiniStar = (cx: number, cy: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.42;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  const starPalette = ['#facc15', '#38bdf8', '#f472b6', '#ffffff'];
  for (let i = 0; i < 16; i++) {
    const sx = (hash2d(i * 3.1, 1.7) * 0.86 + 0.07) * size;
    const sy = (hash2d(2.3, i * 5.7) * 0.86 + 0.07) * size;
    const sr = 5 + hash2d(i, i) * 7;
    drawMiniStar(sx, sy, sr, starPalette[i % starPalette.length]!);
  }
  return canvas;
}

export function setCustomTextureFromDataUrl(dataUrl: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      customTextureCanvas = c;
      customTextureUrl = dataUrl;
      resolve(c);
    };
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = dataUrl;
  });
}

export function getTexturePatternCanvas(
  preset: TexturePresetId,
  customDataUrl?: string | null
): HTMLCanvasElement {
  if (preset === 'custom') {
    if (customDataUrl && customDataUrl !== customTextureUrl) {
      void setCustomTextureFromDataUrl(customDataUrl).catch(() => undefined);
    }
    if (customTextureCanvas) return customTextureCanvas;
    return getTexturePatternCanvas('dots');
  }
  const existing = patternCanvasCache.get(preset);
  if (existing) return existing;
  const built = buildProceduralTexture(preset);
  patternCanvasCache.set(preset, built);
  return built;
}

export function getTexturePreviewDataUrl(preset: Exclude<TexturePresetId, 'custom'>): string {
  const cached = previewDataUrlCache.get(preset);
  if (cached) return cached;
  const c = getTexturePatternCanvas(preset);
  const url = c.toDataURL('image/png');
  previewDataUrlCache.set(preset, url);
  return url;
}

/**
 * Stamps a texture pattern dab onto the destination raster context.
 * Uses document-aligned DOMMatrix tiling so continuous painting produces seamless textures.
 */
export function stampTextureDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  hardness: number,
  opacity: number,
  preset: TexturePresetId,
  scalePct: number,
  selection: SelectionState | null,
  customDataUrl?: string | null
): void {
  const r = Math.max(4, radius);
  const texCanvas = getTexturePatternCanvas(preset, customDataUrl);
  const pattern = ctx.createPattern(texCanvas, 'repeat');
  if (!pattern) return;

  const scale = Math.max(0.15, Math.min(5, scalePct / 100));
  if (typeof DOMMatrix !== 'undefined' && pattern.setTransform) {
    const m = new DOMMatrix().scale(scale, scale);
    pattern.setTransform(m);
  }

  ctx.save();
  if (selection) {
    applySelectionClip(ctx, selection);
  }
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));

  if (hardness >= 90) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = pattern;
    ctx.fill();
  } else {
    // Draw textured circle into a temp canvas and feather its edges with radial alpha mask
    const size = Math.ceil(r * 2);
    const tmp = document.createElement('canvas');
    tmp.width = size;
    tmp.height = size;
    const tctx = tmp.getContext('2d');
    if (tctx) {
      const pat = tctx.createPattern(texCanvas, 'repeat');
      if (pat) {
        if (typeof DOMMatrix !== 'undefined' && pat.setTransform) {
          const offsetX = -(x - r);
          const offsetY = -(y - r);
          const m = new DOMMatrix().translate(offsetX, offsetY).scale(scale, scale);
          pat.setTransform(m);
        }
        tctx.fillStyle = pat;
        tctx.fillRect(0, 0, size, size);
        tctx.globalCompositeOperation = 'destination-in';
        const inner = Math.max(0, Math.min(0.98, hardness / 100)) * r;
        const grad = tctx.createRadialGradient(r, r, inner, r, r, r);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        tctx.fillStyle = grad;
        tctx.fillRect(0, 0, size, size);
        ctx.drawImage(tmp, x - r, y - r);
      }
    }
  }

  ctx.restore();
}
