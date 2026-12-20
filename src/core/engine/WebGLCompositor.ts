import type { PixlDocument, ViewportTransform } from '../../types';
import { Matrix2D } from '../math/Matrix2D';
import { hexToRgba } from '../math/color';
import {
  BLEND_MODE_INDEX,
  BLIT_FRAGMENT_SHADER,
  CHECKERBOARD_FRAGMENT_SHADER,
  LAYER_BLEND_FRAGMENT_SHADER,
  QUAD_VERTEX_SHADER,
} from './shaders';
import { TextureManager } from './TextureManager';
import { getPixelMaskDocRect } from './pixelMaskOps';

interface FBO {
  framebuffer: WebGLFramebuffer;
  texture: WebGLTexture;
  width: number;
  height: number;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to allocate WebGLShader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'Unknown shader error';
    gl.deleteShader(shader);
    throw new Error(`GLSL compile failed: ${info}`);
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('Unable to allocate WebGLProgram');
  gl.attachShader(prog, vert);
  gl.attachShader(prog, frag);
  gl.linkProgram(prog);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) ?? 'Unknown link error';
    gl.deleteProgram(prog);
    throw new Error(`GLSL link failed: ${info}`);
  }
  return prog;
}

/**
 * Hybrid WebGL2 Compositor with ping-pong FBO blending for 27 GLSL blend modes,
 * automatic Canvas2D fallback, 60fps requestAnimationFrame loop, and clean GPU disposal.
 */
export class WebGLCompositor {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private fallback2d: CanvasRenderingContext2D | null = null;
  private textureManager: TextureManager;

  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private checkerProgram: WebGLProgram | null = null;
  private blendProgram: WebGLProgram | null = null;
  private blitProgram: WebGLProgram | null = null;
  private pingPong: [FBO | null, FBO | null] = [null, null];
  private activeFboIndex = 0;

  private rafId: number | null = null;
  private needsRender = true;
  private currentDoc: PixlDocument | null = null;
  private viewport: ViewportTransform = { panX: 0, panY: 0, zoom: 1 };
  private onCompositeReadback?: (pixels: Uint8ClampedArray, width: number, height: number) => void;
  private lastHistogramTime = 0;

  constructor(
    canvas: HTMLCanvasElement,
    textureManager: TextureManager,
    onCompositeReadback?: (pixels: Uint8ClampedArray, width: number, height: number) => void
  ) {
    this.canvas = canvas;
    this.textureManager = textureManager;
    this.onCompositeReadback = onCompositeReadback;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });

    if (gl) {
      this.gl = gl;
      this.initGL(gl);
      this.textureManager.attachGL(gl);
    } else {
      this.fallback2d = canvas.getContext('2d');
      this.textureManager.attachGL(null);
    }
  }

  public isWebGL2Active(): boolean {
    return this.gl !== null;
  }

  private initGL(gl: WebGL2RenderingContext): void {
    this.checkerProgram = linkProgram(gl, QUAD_VERTEX_SHADER, CHECKERBOARD_FRAGMENT_SHADER);
    this.blendProgram = linkProgram(gl, QUAD_VERTEX_SHADER, LAYER_BLEND_FRAGMENT_SHADER);
    this.blitProgram = linkProgram(gl, QUAD_VERTEX_SHADER, BLIT_FRAGMENT_SHADER);

    // Full-quad geometry [0..1] with UVs [0..1]
    const vertices = new Float32Array([
      0, 0, 0, 0,
      1, 0, 1, 0,
      0, 1, 0, 1,
      0, 1, 0, 1,
      1, 0, 1, 0,
      1, 1, 1, 1,
    ]);

    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);
  }

  private ensureFBOs(width: number, height: number): void {
    const gl = this.gl;
    if (!gl) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);

    for (let i = 0; i < 2; i++) {
      const existing = this.pingPong[i];
      if (existing && existing.width === w && existing.height === h) {
        continue;
      }
      if (existing) {
        gl.deleteFramebuffer(existing.framebuffer);
        gl.deleteTexture(existing.texture);
      }
      const tex = gl.createTexture();
      const fb = gl.createFramebuffer();
      if (!tex || !fb) continue;

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

      this.pingPong[i] = { framebuffer: fb, texture: tex, width: w, height: h };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  public updateState(doc: PixlDocument | null, viewport: ViewportTransform): void {
    this.currentDoc = doc;
    this.viewport = viewport;
    this.requestRender();
  }

  public requestRender(): void {
    this.needsRender = true;
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    this.rafId = null;
    if (!this.needsRender) return;
    this.needsRender = false;
    this.renderFrame();
  };

  public resizeCanvas(cssWidth: number, cssHeight: number, dpr: number): void {
    const targetW = Math.max(1, Math.round(cssWidth * dpr));
    const targetH = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.requestRender();
    }
  }

  private renderFrame(): void {
    const doc = this.currentDoc;
    if (this.gl) {
      this.renderWebGL2(this.gl, doc);
    } else if (this.fallback2d) {
      this.renderFallback2D(this.fallback2d, doc);
    }
  }

  private renderWebGL2(gl: WebGL2RenderingContext, doc: PixlDocument | null): void {
    const vw = this.canvas.width;
    const vh = this.canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, vw, vh);
    gl.clearColor(0.078, 0.078, 0.086, 1.0); // #141416 workspace surround
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (!doc || !this.checkerProgram || !this.blendProgram || !this.blitProgram || !this.vao) {
      return;
    }

    this.ensureFBOs(doc.width, doc.height);
    const fbo0 = this.pingPong[0];
    const fbo1 = this.pingPong[1];
    if (!fbo0 || !fbo1) return;

    gl.bindVertexArray(this.vao);

    // 1. Render document backdrop (checkerboard or solid bg) into fbo0
    let writeIdx = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo0.framebuffer);
    gl.viewport(0, 0, doc.width, doc.height);
    gl.useProgram(this.checkerProgram);

    const ndcFull = new Matrix2D([2, 0, 0, 0, 2, 0, -1, -1, 1]);
    gl.uniformMatrix3fv(gl.getUniformLocation(this.checkerProgram, 'u_matrix'), false, ndcFull.m);
    gl.uniform2f(gl.getUniformLocation(this.checkerProgram, 'u_docSize'), doc.width, doc.height);
    gl.uniform1f(gl.getUniformLocation(this.checkerProgram, 'u_cellSize'), 12);
    if (doc.backgroundColor) {
      const rgba = hexToRgba(doc.backgroundColor, 1);
      gl.uniform1i(gl.getUniformLocation(this.checkerProgram, 'u_hasBgColor'), 1);
      gl.uniform4f(
        gl.getUniformLocation(this.checkerProgram, 'u_bgColor'),
        rgba.r / 255,
        rgba.g / 255,
        rgba.b / 255,
        1.0
      );
    } else {
      gl.uniform1i(gl.getUniformLocation(this.checkerProgram, 'u_hasBgColor'), 0);
      gl.uniform4f(gl.getUniformLocation(this.checkerProgram, 'u_bgColor'), 0, 0, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Ping-pong composite visible layers bottom-to-top
    gl.useProgram(this.blendProgram);
    const uMatrixLoc = gl.getUniformLocation(this.blendProgram, 'u_matrix');
    const uBackdropLoc = gl.getUniformLocation(this.blendProgram, 'u_backdrop');
    const uSourceLoc = gl.getUniformLocation(this.blendProgram, 'u_source');
    const uOpacityLoc = gl.getUniformLocation(this.blendProgram, 'u_opacity');
    const uFillLoc = gl.getUniformLocation(this.blendProgram, 'u_fillOpacity');
    const uModeLoc = gl.getUniformLocation(this.blendProgram, 'u_blendMode');
    const uDocSizeLoc = gl.getUniformLocation(this.blendProgram, 'u_docSize');
    const uSrcRectLoc = gl.getUniformLocation(this.blendProgram, 'u_srcRect');

    for (const layer of doc.layers) {
      if (!layer.visible || layer.type === 'group') continue;
      if (layer.opacity <= 0 || layer.fillOpacity <= 0) continue;

      const srcTex = this.textureManager.getOrUploadTexture(
        layer.id,
        layer.type === 'pixel-mask'
      );
      if (!srcTex) continue;

      const readFbo = this.pingPong[writeIdx]!;
      const nextIdx = 1 - writeIdx;
      const writeFbo = this.pingPong[nextIdx]!;

      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo.framebuffer);
      gl.viewport(0, 0, doc.width, doc.height);

      // Keep quad full-screen so backdrop reads stay 1:1; map layer bounds via u_srcRect.
      gl.uniformMatrix3fv(uMatrixLoc, false, ndcFull.m);
      if (layer.type === 'pixel-mask' && layer.pixelMask) {
        const rect = getPixelMaskDocRect(
          doc.width,
          doc.height,
          layer.pixelMask.gridWidth,
          layer.pixelMask.gridHeight
        );
        gl.uniform4f(
          uSrcRectLoc,
          (rect.x + layer.transform.x) / doc.width,
          (rect.y + layer.transform.y) / doc.height,
          rect.width / doc.width,
          rect.height / doc.height
        );
      } else {
        gl.uniform4f(
          uSrcRectLoc,
          layer.transform.x / doc.width,
          layer.transform.y / doc.height,
          1.0,
          1.0
        );
      }

      gl.uniform1f(uOpacityLoc, layer.opacity);
      gl.uniform1f(uFillLoc, layer.fillOpacity);
      gl.uniform1i(uModeLoc, BLEND_MODE_INDEX[layer.blendMode] ?? 0);
      gl.uniform2f(uDocSizeLoc, doc.width, doc.height);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, readFbo.texture);
      gl.uniform1i(uBackdropLoc, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(uSourceLoc, 1);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      writeIdx = nextIdx;
    }

    this.activeFboIndex = writeIdx;
    const finalFbo = this.pingPong[writeIdx]!;

    // Optional throttled histogram readback (at most every ~180ms)
    const now = performance.now();
    if (this.onCompositeReadback && now - this.lastHistogramTime > 180) {
      this.lastHistogramTime = now;
      gl.bindFramebuffer(gl.FRAMEBUFFER, finalFbo.framebuffer);
      const pixels = new Uint8ClampedArray(doc.width * doc.height * 4);
      gl.readPixels(0, 0, doc.width, doc.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      this.onCompositeReadback(pixels, doc.width, doc.height);
    }

    // 3. Blit final composite onto viewport canvas with Pan & Zoom matrix
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, vw, vh);
    gl.useProgram(this.blitProgram);

    const dpr = window.devicePixelRatio || 1;
    const cssW = vw / dpr;
    const cssH = vh / dpr;
    const scaledW = doc.width * this.viewport.zoom;
    const scaledH = doc.height * this.viewport.zoom;
    const centerX = cssW * 0.5 + this.viewport.panX;
    const centerY = cssH * 0.5 + this.viewport.panY;

    const leftPx = centerX - scaledW * 0.5;
    const topPx = centerY - scaledH * 0.5;

    // Map unit quad [0..1] (where v_texCoord.y=0 is doc top) -> CSS pixels -> WebGL NDC (Y-up)
    // Quad y=0 maps to topPx (NDC +1 side), quad y=1 maps to topPx+scaledH (NDC -1 side)
    const sxNdc = (scaledW / cssW) * 2;
    const syNdc = -(scaledH / cssH) * 2;
    const txNdc = (leftPx / cssW) * 2 - 1;
    const tyNdc = 1 - (topPx / cssH) * 2;

    const viewportMatrix = new Matrix2D([
      sxNdc, 0, 0,
      0, syNdc, 0,
      txNdc, tyNdc, 1,
    ]);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, finalFbo.texture);
    // Crisp nearest-neighbor pixels when zoomed >= 300%, smooth bilinear otherwise
    const filter = this.viewport.zoom >= 3 ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);

    gl.uniformMatrix3fv(gl.getUniformLocation(this.blitProgram, 'u_matrix'), false, viewportMatrix.m);
    gl.uniform1i(gl.getUniformLocation(this.blitProgram, 'u_texture'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.bindVertexArray(null);
  }

  private renderFallback2D(ctx: CanvasRenderingContext2D, doc: PixlDocument | null): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, w, h);
    if (!doc) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = w / dpr;
    const cssH = h / dpr;
    const scaledW = doc.width * this.viewport.zoom;
    const scaledH = doc.height * this.viewport.zoom;
    const left = (cssW * 0.5 + this.viewport.panX - scaledW * 0.5) * dpr;
    const top = (cssH * 0.5 + this.viewport.panY - scaledH * 0.5) * dpr;

    ctx.save();
    ctx.translate(left, top);
    ctx.scale(this.viewport.zoom * dpr, this.viewport.zoom * dpr);
    ctx.fillStyle = doc.backgroundColor ?? '#28282e';
    ctx.fillRect(0, 0, doc.width, doc.height);

    for (const layer of doc.layers) {
      if (!layer.visible || layer.type === 'group') continue;
      const surface = this.textureManager.getSurface(layer.id);
      if (!surface) continue;
      ctx.globalAlpha = layer.opacity * layer.fillOpacity;
      if (layer.type === 'pixel-mask' && layer.pixelMask) {
        const rect = getPixelMaskDocRect(
          doc.width,
          doc.height,
          layer.pixelMask.gridWidth,
          layer.pixelMask.gridHeight
        );
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          surface.canvas,
          rect.x + layer.transform.x,
          rect.y + layer.transform.y,
          rect.width,
          rect.height
        );
        ctx.imageSmoothingEnabled = true;
      } else {
        ctx.drawImage(surface.canvas, layer.transform.x, layer.transform.y);
      }
    }
    ctx.restore();
  }

  public sampleCompositePixel(docX: number, docY: number): [number, number, number, number] | null {
    const doc = this.currentDoc;
    if (!doc) return null;
    const ix = Math.floor(docX);
    const iy = Math.floor(docY);
    if (ix < 0 || iy < 0 || ix >= doc.width || iy >= doc.height) return null;

    const gl = this.gl;
    const fbo = this.pingPong[this.activeFboIndex];
    if (gl && fbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
      const buf = new Uint8Array(4);
      // FBO row 0 holds document top (y=0)
      gl.readPixels(ix, iy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return [buf[0]!, buf[1]!, buf[2]!, buf[3]!];
    }
    return null;
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const gl = this.gl;
    if (gl) {
      for (const fbo of this.pingPong) {
        if (fbo) {
          gl.deleteFramebuffer(fbo.framebuffer);
          gl.deleteTexture(fbo.texture);
        }
      }
      this.pingPong = [null, null];
      if (this.checkerProgram) gl.deleteProgram(this.checkerProgram);
      if (this.blendProgram) gl.deleteProgram(this.blendProgram);
      if (this.blitProgram) gl.deleteProgram(this.blitProgram);
      if (this.vbo) gl.deleteBuffer(this.vbo);
      if (this.vao) gl.deleteVertexArray(this.vao);
    }
    this.textureManager.attachGL(null);
  }
}
