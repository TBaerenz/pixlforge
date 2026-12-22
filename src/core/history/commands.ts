import { sharedTextureManager } from '../engine/TextureManager';
import { renderVectorLayerToSurface } from '../engine/vectorRenderer';
import { renderResizedPixelMask } from '../engine/pixelMaskOps';
import type { HistoryCommand, Layer, PixelMaskResizeMode, PixlDocument } from '../../types';
import { compressRgbaRle, decompressRgbaRle } from './HistoryManager';

export type DocMutator = (fn: (doc: PixlDocument) => void) => void;

function uid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export class AddLayerCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId = 'layers';
  readonly timestamp = Date.now();
  private layerSnapshot: Layer;
  private insertIndex: number;
  private mutateDoc: DocMutator;
  private initialPixels: ImageData | null;

  constructor(
    mutateDoc: DocMutator,
    layer: Layer,
    insertIndex: number,
    initialPixels: ImageData | null = null,
    label?: string
  ) {
    this.mutateDoc = mutateDoc;
    this.layerSnapshot = structuredClone(layer);
    this.insertIndex = insertIndex;
    this.initialPixels = initialPixels;
    this.label = label ?? `Neue Ebene: ${layer.name}`;
  }

  execute(): void {
    const surface = sharedTextureManager.ensureSurface(this.layerSnapshot.id, this.initialPixels?.width ?? 1, this.initialPixels?.height ?? 1);
    if (this.initialPixels) {
      surface.ctx.putImageData(this.initialPixels, 0, 0);
      sharedTextureManager.markDirty(this.layerSnapshot.id);
    }
    const thumb = sharedTextureManager.generateLayerThumbnail(
      this.layerSnapshot.id,
      44,
      this.layerSnapshot.type === 'pixel-mask'
    );
    this.mutateDoc((doc) => {
      if (this.layerSnapshot.type === 'pixel-mask' && this.layerSnapshot.pixelMask) {
        const gw = Math.max(1, this.layerSnapshot.pixelMask.gridWidth);
        const gh = Math.max(1, this.layerSnapshot.pixelMask.gridHeight);
        if (surface.width !== gw || surface.height !== gh) {
          sharedTextureManager.ensureSurface(this.layerSnapshot.id, gw, gh);
        }
      } else if (surface.width !== doc.width || surface.height !== doc.height) {
        sharedTextureManager.ensureSurface(this.layerSnapshot.id, doc.width, doc.height);
      }
      const idx = Math.max(0, Math.min(doc.layers.length, this.insertIndex));
      const copy = structuredClone(this.layerSnapshot);
      copy.thumbnailDataUrl = thumb;
      doc.layers.splice(idx, 0, copy);
      doc.activeLayerId = copy.id;
      doc.selectedLayerIds = [copy.id];
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }

  undo(): void {
    this.mutateDoc((doc) => {
      const idx = doc.layers.findIndex((l) => l.id === this.layerSnapshot.id);
      if (idx !== -1) {
        doc.layers.splice(idx, 1);
        if (doc.activeLayerId === this.layerSnapshot.id) {
          const fallback = doc.layers[Math.max(0, idx - 1)] ?? doc.layers[0] ?? null;
          doc.activeLayerId = fallback ? fallback.id : null;
          doc.selectedLayerIds = fallback ? [fallback.id] : [];
        }
        doc.dirty = true;
        doc.updatedAt = Date.now();
      }
    });
    sharedTextureManager.deleteLayer(this.layerSnapshot.id);
  }

  dispose(): void {
    this.initialPixels = null;
  }

  byteSize(): number {
    return (this.initialPixels?.data.byteLength ?? 0) + 1024;
  }
}

export class DeleteLayerCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId = 'layers';
  readonly timestamp = Date.now();
  private layerSnapshot: Layer;
  private originalIndex: number;
  private packedPixels: Uint8Array | null = null;
  private pixelWidth = 0;
  private pixelHeight = 0;
  private mutateDoc: DocMutator;

  constructor(mutateDoc: DocMutator, layer: Layer, originalIndex: number) {
    this.mutateDoc = mutateDoc;
    this.layerSnapshot = structuredClone(layer);
    this.originalIndex = originalIndex;
    this.label = `Ebene löschen: ${layer.name}`;

    const img = sharedTextureManager.cloneSurfaceData(layer.id);
    if (img) {
      this.pixelWidth = img.width;
      this.pixelHeight = img.height;
      this.packedPixels = compressRgbaRle(img.data);
    }
  }

  execute(): void {
    this.mutateDoc((doc) => {
      const idx = doc.layers.findIndex((l) => l.id === this.layerSnapshot.id);
      if (idx !== -1) {
        doc.layers.splice(idx, 1);
        const next = doc.layers[Math.min(idx, doc.layers.length - 1)] ?? null;
        doc.activeLayerId = next ? next.id : null;
        doc.selectedLayerIds = next ? [next.id] : [];
        doc.dirty = true;
        doc.updatedAt = Date.now();
      }
    });
    sharedTextureManager.deleteLayer(this.layerSnapshot.id);
  }

  undo(): void {
    if (this.packedPixels && this.pixelWidth > 0 && this.pixelHeight > 0) {
      const raw = decompressRgbaRle(this.packedPixels, this.pixelWidth * this.pixelHeight * 4);
      const imgData = new ImageData(new Uint8ClampedArray(raw), this.pixelWidth, this.pixelHeight);
      sharedTextureManager.restoreSurfaceData(this.layerSnapshot.id, imgData);
    }
    this.mutateDoc((doc) => {
      const idx = Math.max(0, Math.min(doc.layers.length, this.originalIndex));
      doc.layers.splice(idx, 0, structuredClone(this.layerSnapshot));
      doc.activeLayerId = this.layerSnapshot.id;
      doc.selectedLayerIds = [this.layerSnapshot.id];
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }

  dispose(): void {
    this.packedPixels = null;
  }

  byteSize(): number {
    return (this.packedPixels?.byteLength ?? 0) + 1024;
  }
}

export class UpdateLayerCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId = 'layers';
  readonly timestamp = Date.now();
  private layerId: string;
  private before: Partial<Layer>;
  private after: Partial<Layer>;
  private mutateDoc: DocMutator;

  constructor(
    mutateDoc: DocMutator,
    layerId: string,
    label: string,
    before: Partial<Layer>,
    after: Partial<Layer>
  ) {
    this.mutateDoc = mutateDoc;
    this.layerId = layerId;
    this.label = label;
    this.before = structuredClone(before);
    this.after = structuredClone(after);
  }

  execute(): void {
    this.apply(this.after);
  }

  undo(): void {
    this.apply(this.before);
  }

  private apply(patch: Partial<Layer>): void {
    this.mutateDoc((doc) => {
      const layer = doc.layers.find((l) => l.id === this.layerId);
      if (layer) {
        Object.assign(layer, structuredClone(patch));
        doc.dirty = true;
        doc.updatedAt = Date.now();
      }
    });
  }
}

export class ReorderLayerCommand implements HistoryCommand {
  readonly id = uid();
  readonly label = 'Ebenenreihenfolge ändern';
  readonly toolId = 'layers';
  readonly timestamp = Date.now();
  private fromIndex: number;
  private toIndex: number;
  private mutateDoc: DocMutator;

  constructor(mutateDoc: DocMutator, fromIndex: number, toIndex: number) {
    this.mutateDoc = mutateDoc;
    this.fromIndex = fromIndex;
    this.toIndex = toIndex;
  }

  execute(): void {
    this.move(this.fromIndex, this.toIndex);
  }

  undo(): void {
    this.move(this.toIndex, this.fromIndex);
  }

  private move(from: number, to: number): void {
    this.mutateDoc((doc) => {
      if (from < 0 || from >= doc.layers.length || to < 0 || to >= doc.layers.length) return;
      const [item] = doc.layers.splice(from, 1);
      if (!item) return;
      doc.layers.splice(to, 0, item);
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }
}

/**
 * Compressed pixel-snapshot command for raster strokes (Brush / Eraser).
 */
export class RasterStrokeCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId: string;
  readonly timestamp = Date.now();
  private layerId: string;
  private width: number;
  private height: number;
  private beforePacked: Uint8Array | null;
  private afterPacked: Uint8Array | null;
  private mutateDoc: DocMutator;
  private isFirstExecution = true;

  constructor(
    mutateDoc: DocMutator,
    layerId: string,
    label: string,
    toolId: string,
    beforeImage: ImageData,
    afterImage: ImageData
  ) {
    this.mutateDoc = mutateDoc;
    this.layerId = layerId;
    this.label = label;
    this.toolId = toolId;
    this.width = beforeImage.width;
    this.height = beforeImage.height;
    this.beforePacked = compressRgbaRle(beforeImage.data);
    this.afterPacked = compressRgbaRle(afterImage.data);
  }

  execute(): void {
    // On initial commit the surface already holds the stroke pixels; just update metadata/thumbnail.
    if (this.isFirstExecution) {
      this.isFirstExecution = false;
      this.syncMeta();
      return;
    }
    if (!this.afterPacked) return;
    const raw = decompressRgbaRle(this.afterPacked, this.width * this.height * 4);
    const img = new ImageData(new Uint8ClampedArray(raw), this.width, this.height);
    sharedTextureManager.restoreSurfaceData(this.layerId, img);
    this.syncMeta();
  }

  undo(): void {
    if (!this.beforePacked) return;
    const raw = decompressRgbaRle(this.beforePacked, this.width * this.height * 4);
    const img = new ImageData(new Uint8ClampedArray(raw), this.width, this.height);
    sharedTextureManager.restoreSurfaceData(this.layerId, img);
    this.syncMeta();
  }

  private syncMeta(): void {
    this.mutateDoc((doc) => {
      const layer = doc.layers.find((l) => l.id === this.layerId);
      if (layer) {
        layer.pixelRevision += 1;
        layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(
          this.layerId,
          44,
          layer.type === 'pixel-mask'
        );
      }
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }

  dispose(): void {
    this.beforePacked = null;
    this.afterPacked = null;
  }

  byteSize(): number {
    return (this.beforePacked?.byteLength ?? 0) + (this.afterPacked?.byteLength ?? 0);
  }
}

export class VectorObjectsCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId = 'vector';
  readonly timestamp = Date.now();
  private layerId: string;
  private beforeObjects: Layer['vectorObjects'];
  private afterObjects: Layer['vectorObjects'];
  private beforeSelectedId: string | null;
  private afterSelectedId: string | null;
  private mutateDoc: DocMutator;

  constructor(
    mutateDoc: DocMutator,
    layerId: string,
    label: string,
    beforeObjects: Layer['vectorObjects'],
    afterObjects: Layer['vectorObjects'],
    beforeSelectedId: string | null,
    afterSelectedId: string | null
  ) {
    this.mutateDoc = mutateDoc;
    this.layerId = layerId;
    this.label = label;
    this.beforeObjects = structuredClone(beforeObjects ?? []);
    this.afterObjects = structuredClone(afterObjects ?? []);
    this.beforeSelectedId = beforeSelectedId;
    this.afterSelectedId = afterSelectedId;
  }

  execute(): void {
    this.apply(this.afterObjects, this.afterSelectedId);
  }

  undo(): void {
    this.apply(this.beforeObjects, this.beforeSelectedId);
  }

  private apply(objs: Layer['vectorObjects'], selectedId: string | null): void {
    this.mutateDoc((doc) => {
      const layer = doc.layers.find((l) => l.id === this.layerId);
      if (!layer) return;
      layer.vectorObjects = structuredClone(objs ?? []);
      renderVectorLayerToSurface(layer, doc.width, doc.height);
      layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(layer.id);
      layer.pixelRevision += 1;
      doc.selectedVectorObjectId = selectedId;
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }
}

export class CropDocumentCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId = 'crop';
  readonly timestamp = Date.now();
  private cropX: number;
  private cropY: number;
  private cropW: number;
  private cropH: number;
  private beforeWidth: number;
  private beforeHeight: number;
  private beforeLayers: Layer[];
  private beforeRasterPacked = new Map<string, { w: number; h: number; packed: Uint8Array }>();
  private mutateDoc: DocMutator;

  constructor(
    mutateDoc: DocMutator,
    doc: PixlDocument,
    cropX: number,
    cropY: number,
    cropW: number,
    cropH: number
  ) {
    this.mutateDoc = mutateDoc;
    this.cropX = cropX;
    this.cropY = cropY;
    this.cropW = cropW;
    this.cropH = cropH;
    this.beforeWidth = doc.width;
    this.beforeHeight = doc.height;
    this.beforeLayers = structuredClone(doc.layers);
    this.label = `Freistellen (${cropW} × ${cropH} px)`;

    for (const layer of doc.layers) {
      if (layer.type === 'raster') {
        const img = sharedTextureManager.cloneSurfaceData(layer.id);
        if (img) {
          this.beforeRasterPacked.set(layer.id, {
            w: img.width,
            h: img.height,
            packed: compressRgbaRle(img.data),
          });
        }
      }
    }
  }

  execute(): void {
    const cx = this.cropX;
    const cy = this.cropY;
    const cw = this.cropW;
    const ch = this.cropH;

    for (const layer of this.beforeLayers) {
      if (layer.type === 'raster') {
        const rec = this.beforeRasterPacked.get(layer.id);
        const temp = document.createElement('canvas');
        temp.width = cw;
        temp.height = ch;
        const tctx = temp.getContext('2d');
        if (tctx && rec) {
          const raw = decompressRgbaRle(rec.packed, rec.w * rec.h * 4);
          const img = new ImageData(new Uint8ClampedArray(raw), rec.w, rec.h);
          const srcCanvas = document.createElement('canvas');
          srcCanvas.width = rec.w;
          srcCanvas.height = rec.h;
          srcCanvas.getContext('2d')?.putImageData(img, 0, 0);
          tctx.drawImage(srcCanvas, -cx + layer.transform.x, -cy + layer.transform.y);
        }
        const nextSurf = sharedTextureManager.ensureSurface(layer.id, cw, ch);
        nextSurf.ctx.clearRect(0, 0, cw, ch);
        nextSurf.ctx.drawImage(temp, 0, 0);
        sharedTextureManager.markDirty(layer.id);
      }
    }

    this.mutateDoc((doc) => {
      doc.width = cw;
      doc.height = ch;
      doc.selection = null;
      for (const layer of doc.layers) {
        if (layer.type === 'raster') {
          layer.transform.x = 0;
          layer.transform.y = 0;
        } else if ((layer.type === 'vector' || layer.type === 'text' || layer.type === 'shape') && layer.vectorObjects) {
          for (const obj of layer.vectorObjects) {
            obj.x -= cx;
            obj.y -= cy;
            if (obj.points) {
              for (const pt of obj.points) {
                pt.x -= cx;
                pt.y -= cy;
                if (pt.inX !== undefined) pt.inX -= cx;
                if (pt.inY !== undefined) pt.inY -= cy;
                if (pt.outX !== undefined) pt.outX -= cx;
                if (pt.outY !== undefined) pt.outY -= cy;
              }
            }
          }
          renderVectorLayerToSurface(layer, cw, ch);
        }
        layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(
          layer.id,
          44,
          layer.type === 'pixel-mask'
        );
      }
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }

  undo(): void {
    for (const layer of this.beforeLayers) {
      if (layer.type === 'raster') {
        const rec = this.beforeRasterPacked.get(layer.id);
        if (rec) {
          const raw = decompressRgbaRle(rec.packed, rec.w * rec.h * 4);
          const img = new ImageData(new Uint8ClampedArray(raw), rec.w, rec.h);
          sharedTextureManager.restoreSurfaceData(layer.id, img);
        }
      }
    }

    this.mutateDoc((doc) => {
      doc.width = this.beforeWidth;
      doc.height = this.beforeHeight;
      doc.layers = structuredClone(this.beforeLayers);
      doc.selection = null;
      for (const layer of doc.layers) {
        if (layer.type === 'vector' || layer.type === 'text' || layer.type === 'shape') {
          renderVectorLayerToSurface(layer, this.beforeWidth, this.beforeHeight);
        }
        layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(
          layer.id,
          44,
          layer.type === 'pixel-mask'
        );
      }
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }

  dispose(): void {
    this.beforeRasterPacked.clear();
  }

  byteSize(): number {
    let total = 2048;
    for (const item of this.beforeRasterPacked.values()) {
      total += item.packed.byteLength;
    }
    return total;
  }
}

export class ResizePixelMaskCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId = 'pixel-mask';
  readonly timestamp = Date.now();
  private layerId: string;
  private beforeWidth: number;
  private beforeHeight: number;
  private afterWidth: number;
  private afterHeight: number;
  private beforePacked: Uint8Array | null;
  private afterPacked: Uint8Array | null;
  private mutateDoc: DocMutator;

  constructor(
    mutateDoc: DocMutator,
    layerId: string,
    newWidth: number,
    newHeight: number,
    mode: PixelMaskResizeMode,
    offsetX: number,
    offsetY: number
  ) {
    this.mutateDoc = mutateDoc;
    this.layerId = layerId;
    const surf = sharedTextureManager.getSurface(layerId);
    this.beforeWidth = surf?.width ?? newWidth;
    this.beforeHeight = surf?.height ?? newHeight;
    this.afterWidth = Math.max(1, Math.min(2048, Math.round(newWidth)));
    this.afterHeight = Math.max(1, Math.min(2048, Math.round(newHeight)));
    this.label = `Pixelmaske ${this.afterWidth}×${this.afterHeight}`;

    if (surf) {
      const beforeImg = surf.ctx.getImageData(0, 0, surf.width, surf.height);
      this.beforePacked = compressRgbaRle(beforeImg.data);

      const resizedCanvas = renderResizedPixelMask(
        surf.canvas,
        this.afterWidth,
        this.afterHeight,
        mode,
        offsetX,
        offsetY
      );
      const afterCtx = resizedCanvas.getContext('2d', { willReadFrequently: true });
      const afterImg = afterCtx
        ? afterCtx.getImageData(0, 0, this.afterWidth, this.afterHeight)
        : new ImageData(this.afterWidth, this.afterHeight);
      this.afterPacked = compressRgbaRle(afterImg.data);
    } else {
      this.beforePacked = null;
      this.afterPacked = null;
    }
  }

  execute(): void {
    this.apply(this.afterWidth, this.afterHeight, this.afterPacked);
  }

  undo(): void {
    this.apply(this.beforeWidth, this.beforeHeight, this.beforePacked);
  }

  private apply(w: number, h: number, packed: Uint8Array | null): void {
    if (packed) {
      const raw = decompressRgbaRle(packed, w * h * 4);
      const img = new ImageData(new Uint8ClampedArray(raw), w, h);
      sharedTextureManager.restoreSurfaceData(this.layerId, img);
    } else {
      const surf = sharedTextureManager.ensureSurface(this.layerId, w, h);
      surf.ctx.clearRect(0, 0, w, h);
      sharedTextureManager.markDirty(this.layerId);
    }
    const thumb = sharedTextureManager.generateLayerThumbnail(this.layerId, 44, true);
    this.mutateDoc((doc) => {
      const layer = doc.layers.find((l) => l.id === this.layerId);
      if (layer) {
        layer.pixelMask = {
          gridWidth: w,
          gridHeight: h,
          showGrid: layer.pixelMask?.showGrid ?? true,
        };
        layer.pixelRevision += 1;
        layer.thumbnailDataUrl = thumb;
      }
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }

  dispose(): void {
    this.beforePacked = null;
    this.afterPacked = null;
  }

  byteSize(): number {
    return (this.beforePacked?.byteLength ?? 0) + (this.afterPacked?.byteLength ?? 0) + 512;
  }
}

/**
 * Undoable command for importing a pixel file or pixel-art image into an existing Pixelmaske layer.
 */
export class ReplacePixelMaskCommand implements HistoryCommand {
  readonly id = uid();
  readonly label: string;
  readonly toolId = 'pixel-mask';
  readonly timestamp = Date.now();
  private layerId: string;
  private mutateDoc: DocMutator;
  private beforeWidth: number;
  private beforeHeight: number;
  private afterWidth: number;
  private afterHeight: number;
  private beforePacked: Uint8Array | null;
  private afterPacked: Uint8Array | null;

  constructor(
    mutateDoc: DocMutator,
    layerId: string,
    newImageData: ImageData,
    label?: string
  ) {
    this.mutateDoc = mutateDoc;
    this.layerId = layerId;
    this.afterWidth = Math.max(1, newImageData.width);
    this.afterHeight = Math.max(1, newImageData.height);
    this.label = label ?? `Pixelmaske importieren (${this.afterWidth}×${this.afterHeight})`;

    const surf = sharedTextureManager.getSurface(layerId);
    if (surf) {
      this.beforeWidth = surf.width;
      this.beforeHeight = surf.height;
      const beforeImg = surf.ctx.getImageData(0, 0, surf.width, surf.height);
      this.beforePacked = compressRgbaRle(beforeImg.data);
    } else {
      this.beforeWidth = this.afterWidth;
      this.beforeHeight = this.afterHeight;
      this.beforePacked = null;
    }

    this.afterPacked = compressRgbaRle(newImageData.data);
  }

  execute(): void {
    this.apply(this.afterWidth, this.afterHeight, this.afterPacked);
  }

  undo(): void {
    this.apply(this.beforeWidth, this.beforeHeight, this.beforePacked);
  }

  private apply(w: number, h: number, packed: Uint8Array | null): void {
    if (packed) {
      const raw = decompressRgbaRle(packed, w * h * 4);
      const img = new ImageData(new Uint8ClampedArray(raw), w, h);
      sharedTextureManager.restoreSurfaceData(this.layerId, img);
    } else {
      const surf = sharedTextureManager.ensureSurface(this.layerId, w, h);
      surf.ctx.clearRect(0, 0, w, h);
      sharedTextureManager.markDirty(this.layerId);
    }
    const thumb = sharedTextureManager.generateLayerThumbnail(this.layerId, 44, true);
    this.mutateDoc((doc) => {
      const layer = doc.layers.find((l) => l.id === this.layerId);
      if (layer) {
        layer.pixelMask = {
          gridWidth: w,
          gridHeight: h,
          showGrid: layer.pixelMask?.showGrid ?? true,
        };
        layer.pixelRevision += 1;
        layer.thumbnailDataUrl = thumb;
      }
      doc.dirty = true;
      doc.updatedAt = Date.now();
    });
  }

  dispose(): void {
    this.beforePacked = null;
    this.afterPacked = null;
  }

  byteSize(): number {
    return (this.beforePacked?.byteLength ?? 0) + (this.afterPacked?.byteLength ?? 0) + 512;
  }
}



