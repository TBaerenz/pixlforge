export interface LayerSurface {
  layerId: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dirtyTexture: boolean;
  revision: number;
}

/**
 * Manages CPU 2D offscreen raster surfaces per layer and synchronizes them
 * with WebGL2 textures, guaranteeing deterministic resource cleanup.
 */
export class TextureManager {
  private surfaces = new Map<string, LayerSurface>();
  private glTextures = new Map<string, WebGLTexture>();
  private gl: WebGL2RenderingContext | null = null;

  attachGL(gl: WebGL2RenderingContext | null): void {
    if (this.gl === gl) return;
    this.disposeGLTextures();
    this.gl = gl;
    for (const surface of this.surfaces.values()) {
      surface.dirtyTexture = true;
    }
  }

  ensureSurface(layerId: string, width: number, height: number): LayerSurface {
    const existing = this.surfaces.get(layerId);
    if (existing && existing.width === width && existing.height === height) {
      return existing;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Failed to create 2D context for layer surface');
    }

    if (existing) {
      ctx.drawImage(existing.canvas, 0, 0);
    }

    const surface: LayerSurface = {
      layerId,
      canvas,
      ctx,
      width: canvas.width,
      height: canvas.height,
      dirtyTexture: true,
      revision: existing ? existing.revision + 1 : 1,
    };

    this.surfaces.set(layerId, surface);
    return surface;
  }

  getSurface(layerId: string): LayerSurface | undefined {
    return this.surfaces.get(layerId);
  }

  markDirty(layerId: string): void {
    const s = this.surfaces.get(layerId);
    if (s) {
      s.dirtyTexture = true;
      s.revision += 1;
    }
  }

  cloneSurfaceData(layerId: string): ImageData | null {
    const s = this.surfaces.get(layerId);
    if (!s) return null;
    return s.ctx.getImageData(0, 0, s.width, s.height);
  }

  restoreSurfaceData(layerId: string, imageData: ImageData): void {
    const s = this.ensureSurface(layerId, imageData.width, imageData.height);
    s.ctx.putImageData(imageData, 0, 0);
    s.dirtyTexture = true;
    s.revision += 1;
  }

  getOrUploadTexture(layerId: string, nearest = false): WebGLTexture | null {
    const gl = this.gl;
    if (!gl) return null;
    const surface = this.surfaces.get(layerId);
    if (!surface) return null;

    let tex = this.glTextures.get(layerId);
    if (!tex) {
      const created = gl.createTexture();
      if (!created) return null;
      tex = created;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.glTextures.set(layerId, tex);
      surface.dirtyTexture = true;
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    const filter = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);

    if (surface.dirtyTexture) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, surface.canvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      surface.dirtyTexture = false;
    }

    return tex;
  }

  generateLayerThumbnail(layerId: string, maxDim = 44, nearest = false): string | undefined {
    const s = this.surfaces.get(layerId);
    if (!s) return undefined;
    const scale = Math.min(maxDim / s.width, maxDim / s.height, 1);
    const w = Math.max(1, Math.round(s.width * scale));
    const h = Math.max(1, Math.round(s.height * scale));
    const thumb = document.createElement('canvas');
    thumb.width = w;
    thumb.height = h;
    const tctx = thumb.getContext('2d');
    if (!tctx) return undefined;
    tctx.imageSmoothingEnabled = !nearest;
    tctx.drawImage(s.canvas, 0, 0, w, h);
    return thumb.toDataURL('image/png');
  }

  deleteLayer(layerId: string): void {
    const tex = this.glTextures.get(layerId);
    if (tex && this.gl) {
      this.gl.deleteTexture(tex);
    }
    this.glTextures.delete(layerId);

    const surface = this.surfaces.get(layerId);
    if (surface) {
      surface.canvas.width = 0;
      surface.canvas.height = 0;
    }
    this.surfaces.delete(layerId);
  }

  disposeGLTextures(): void {
    if (this.gl) {
      for (const tex of this.glTextures.values()) {
        this.gl.deleteTexture(tex);
      }
    }
    this.glTextures.clear();
  }

  disposeAll(): void {
    this.disposeGLTextures();
    for (const surface of this.surfaces.values()) {
      surface.canvas.width = 0;
      surface.canvas.height = 0;
    }
    this.surfaces.clear();
  }
}

export const sharedTextureManager = new TextureManager();

/**
 * Seeds a clean starter composition for the default document so the WebGL2
 * compositor, blend modes, histogram, and painting tools work immediately.
 */
export function seedStarterLayers(
  width: number,
  height: number,
  bgLayerId: string,
  artLayerId: string
): void {
  const bg = sharedTextureManager.ensureSurface(bgLayerId, width, height);
  const bgGrad = bg.ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#18181d');
  bgGrad.addColorStop(0.55, '#20222c');
  bgGrad.addColorStop(1, '#121318');
  bg.ctx.fillStyle = bgGrad;
  bg.ctx.fillRect(0, 0, width, height);
  sharedTextureManager.markDirty(bgLayerId);

  const art = sharedTextureManager.ensureSurface(artLayerId, width, height);
  const ctx = art.ctx;
  ctx.clearRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.5;
  const radius = Math.min(width, height) * 0.24;

  // Crisp studio geometric form
  const orbGrad = ctx.createRadialGradient(
    cx - radius * 0.28,
    cy - radius * 0.28,
    radius * 0.08,
    cx,
    cy,
    radius
  );
  orbGrad.addColorStop(0, '#7dd3fc');
  orbGrad.addColorStop(0.45, '#3b82f6');
  orbGrad.addColorStop(1, '#1d4ed8');

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = orbGrad;
  ctx.fill();

  // Subtle architectural ring
  ctx.lineWidth = Math.max(2, radius * 0.035);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, radius * 1.42, radius * 0.42, -0.35, 0, Math.PI * 2);
  ctx.stroke();

  // Accent polygon prism
  ctx.fillStyle = 'rgba(244, 114, 182, 0.72)';
  ctx.beginPath();
  ctx.moveTo(cx + radius * 0.65, cy - radius * 0.72);
  ctx.lineTo(cx + radius * 1.12, cy + radius * 0.18);
  ctx.lineTo(cx + radius * 0.34, cy + radius * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  sharedTextureManager.markDirty(artLayerId);
}
