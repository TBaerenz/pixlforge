import type { Layer, PixlDocument } from '../../types';
import { sharedTextureManager } from '../engine/TextureManager';
import { renderVectorLayerToSurface } from '../engine/vectorRenderer';
import { seedStarterPixelMask } from '../engine/pixelMaskOps';

export interface PxfLayerPayload {
  layer: Layer;
  rasterPngDataUrl?: string;
}

export interface PxfArchive {
  magic: 'PIXLFORGE_PXF';
  version: 1;
  savedAt: number;
  document: Omit<PixlDocument, 'layers' | 'selection'>;
  layers: PxfLayerPayload[];
}

export function buildPxfArchive(doc: PixlDocument, preserveDirty = false): PxfArchive {
  const layersPayload: PxfLayerPayload[] = doc.layers.map((layer) => {
    const cleanLayer: Layer = {
      ...layer,
      thumbnailDataUrl: undefined,
    };

    if (layer.type === 'raster' || layer.type === 'pixel-mask') {
      const surface = sharedTextureManager.getSurface(layer.id);
      return {
        layer: cleanLayer,
        rasterPngDataUrl: surface ? surface.canvas.toDataURL('image/png') : undefined,
      };
    }

    return { layer: cleanLayer };
  });

  return {
    magic: 'PIXLFORGE_PXF',
    version: 1,
    savedAt: Date.now(),
    document: {
      id: doc.id,
      name: doc.name,
      width: doc.width,
      height: doc.height,
      dpi: doc.dpi,
      bitDepth: doc.bitDepth,
      colorProfile: doc.colorProfile,
      backgroundColor: doc.backgroundColor,
      activeLayerId: doc.activeLayerId,
      selectedLayerIds: doc.selectedLayerIds,
      selectedVectorObjectId: doc.selectedVectorObjectId,
      guides: doc.guides,
      dirty: preserveDirty ? doc.dirty : false,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt || Date.now(),
    },
    layers: layersPayload,
  };
}

export async function restoreDocumentFromPxfArchive(
  parsed: PxfArchive,
  options: { name?: string; preserveId?: boolean; preserveDirty?: boolean } = {}
): Promise<PixlDocument> {
  if (parsed.magic !== 'PIXLFORGE_PXF' || !parsed.document || !Array.isArray(parsed.layers)) {
    throw new Error('Ungültige .pxf-Projektdatei.');
  }

  const docWidth = Math.max(1, parsed.document.width);
  const docHeight = Math.max(1, parsed.document.height);
  const restoredLayers: Layer[] = [];

  for (const item of parsed.layers) {
    const layer = structuredClone(item.layer);
    if (layer.type === 'vector' || layer.type === 'text' || layer.type === 'shape') {
      renderVectorLayerToSurface(layer, docWidth, docHeight);
      layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(layer.id);
    } else if (layer.type === 'raster' || layer.type === 'pixel-mask') {
      const isMask = layer.type === 'pixel-mask';
      const lw = isMask && layer.pixelMask ? Math.max(1, layer.pixelMask.gridWidth) : docWidth;
      const lh = isMask && layer.pixelMask ? Math.max(1, layer.pixelMask.gridHeight) : docHeight;
      const surface = sharedTextureManager.ensureSurface(layer.id, lw, lh);
      surface.ctx.clearRect(0, 0, lw, lh);
      if (item.rasterPngDataUrl) {
        const res = await fetch(item.rasterPngDataUrl);
        const blob = await res.blob();
        const bmp = await createImageBitmap(blob);
        try {
          surface.ctx.imageSmoothingEnabled = !isMask;
          surface.ctx.drawImage(bmp, 0, 0, lw, lh);
        } finally {
          bmp.close();
        }
      } else if (
        isMask &&
        parsed.document.name === 'PixlForge_Studio.pxf' &&
        layer.name === 'Pixelmaske 32×32' &&
        lw === 32 &&
        lh === 32
      ) {
        // Recover starter pixel-art example for older autosaves created before pixel-mask PNG export was saved
        seedStarterPixelMask(surface.ctx);
      }
      sharedTextureManager.markDirty(layer.id);
      layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(layer.id, 44, isMask);
    }
    restoredLayers.push(layer);
  }

  return {
    ...parsed.document,
    id:
      options.preserveId && parsed.document.id
        ? parsed.document.id
        : crypto.randomUUID
          ? crypto.randomUUID()
          : `pxf-${Date.now()}`,
    name: options.name ?? parsed.document.name,
    layers: restoredLayers,
    selection: null,
    dirty: options.preserveDirty ? Boolean(parsed.document.dirty) : false,
    updatedAt: parsed.document.updatedAt || Date.now(),
  };
}

export async function serializeDocumentToPxfBlob(doc: PixlDocument): Promise<Blob> {
  const archive = buildPxfArchive(doc, false);
  const json = JSON.stringify(archive);
  return new Blob([json], { type: 'application/x-pixlforge+json' });
}

export async function parsePxfFile(file: File): Promise<PixlDocument> {
  const text = await file.text();
  const parsed = JSON.parse(text) as PxfArchive;
  return restoreDocumentFromPxfArchive(parsed, { name: file.name, preserveId: false, preserveDirty: false });
}

/**
 * Registers a user-dropped local font (.ttf/.otf/.woff2) in browser memory via FontFace API.
 */
export async function registerLocalFontFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const familyName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '') || 'UserFont';
  const face = new FontFace(familyName, buf);
  await face.load();
  document.fonts.add(face);
  return familyName;
}
