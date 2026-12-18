import type { Layer, PixlDocument } from '../../types';
import { sharedTextureManager } from '../engine/TextureManager';
import { renderVectorLayerToSurface } from '../engine/vectorRenderer';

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

export async function serializeDocumentToPxfBlob(doc: PixlDocument): Promise<Blob> {
  const layersPayload: PxfLayerPayload[] = doc.layers.map((layer) => {
    const cleanLayer: Layer = {
      ...layer,
      thumbnailDataUrl: undefined,
    };

    if (layer.type === 'raster') {
      const surface = sharedTextureManager.getSurface(layer.id);
      return {
        layer: cleanLayer,
        rasterPngDataUrl: surface ? surface.canvas.toDataURL('image/png') : undefined,
      };
    }

    return { layer: cleanLayer };
  });

  const archive: PxfArchive = {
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
      dirty: false,
      createdAt: doc.createdAt,
      updatedAt: Date.now(),
    },
    layers: layersPayload,
  };

  const json = JSON.stringify(archive);
  return new Blob([json], { type: 'application/x-pixlforge+json' });
}

export async function parsePxfFile(file: File): Promise<PixlDocument> {
  const text = await file.text();
  const parsed = JSON.parse(text) as PxfArchive;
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
    } else if (layer.type === 'raster') {
      const surface = sharedTextureManager.ensureSurface(layer.id, docWidth, docHeight);
      surface.ctx.clearRect(0, 0, docWidth, docHeight);
      if (item.rasterPngDataUrl) {
        const res = await fetch(item.rasterPngDataUrl);
        const blob = await res.blob();
        const bmp = await createImageBitmap(blob);
        try {
          surface.ctx.drawImage(bmp, 0, 0);
        } finally {
          bmp.close();
        }
      }
      sharedTextureManager.markDirty(layer.id);
      layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(layer.id);
    }
    restoredLayers.push(layer);
  }

  return {
    ...parsed.document,
    id: crypto.randomUUID ? crypto.randomUUID() : `pxf-${Date.now()}`,
    name: file.name,
    layers: restoredLayers,
    selection: null,
    dirty: false,
    updatedAt: Date.now(),
  };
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
