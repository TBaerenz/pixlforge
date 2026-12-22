import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type {
  BlendMode,
  DocumentColorProfile,
  Guide,
  Layer,
  LayerType,
  PixelMaskResizeMode,
  PixlDocument,
  SelectionState,
  VectorObject,
} from '../types';
import { HistoryManager, type HistorySnapshot } from '../core/history/HistoryManager';
import {
  AddLayerCommand,
  CropDocumentCommand,
  DeleteLayerCommand,
  RasterStrokeCommand,
  ReorderLayerCommand,
  ReplacePixelMaskCommand,
  ResizePixelMaskCommand,
  UpdateLayerCommand,
  VectorObjectsCommand,
  type DocMutator,
} from '../core/history/commands';
import { applySelectionClip, isPointInSelection } from '../core/engine/rasterOps';
import { rgbaToHex } from '../core/math/color';
import type { RGBAColor } from '../types';
import { sharedTextureManager } from '../core/engine/TextureManager';
import { renderVectorLayerToSurface } from '../core/engine/vectorRenderer';
import { parsePxfFile, serializeDocumentToPxfBlob } from '../core/io/pxfFormat';
import { saveLastProjectAutosave } from '../core/io/localPrivacy';
import { seedStarterPixelMask } from '../core/engine/pixelMaskOps';

function createId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function makeLayer(name: string, type: LayerType = 'raster', overrides: Partial<Layer> = {}): Layer {
  return {
    id: createId(),
    name,
    type,
    visible: true,
    opacity: 1,
    fillOpacity: 1,
    blendMode: 'normal',
    clippingMask: false,
    locked: {
      transparentPixels: false,
      imagePixels: false,
      position: false,
      all: false,
    },
    transform: {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotationDeg: 0,
      skewX: 0,
      skewY: 0,
    },
    parentId: null,
    expanded: type === 'group' ? true : undefined,
    mask: null,
    styles: {},
    vectorObjects: type === 'vector' || type === 'text' || type === 'shape' ? [] : undefined,
    pixelRevision: 1,
    ...overrides,
  };
}

function createInitialDocument(): PixlDocument {
  const width = 1280;
  const height = 800;

  const bgLayer = makeLayer('Hintergrund', 'raster');
  const bgSurface = sharedTextureManager.ensureSurface(bgLayer.id, width, height);
  const bgGrad = bgSurface.ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#18181d');
  bgGrad.addColorStop(0.55, '#20222c');
  bgGrad.addColorStop(1, '#121318');
  bgSurface.ctx.fillStyle = bgGrad;
  bgSurface.ctx.fillRect(0, 0, width, height);
  sharedTextureManager.markDirty(bgLayer.id);
  bgLayer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(bgLayer.id);

  // Vector layer with clickable starter vector objects
  const vectorLayer = makeLayer('Vektor-Objekte', 'vector', {
    vectorObjects: [
      {
        id: createId(),
        name: 'Studio-Ellipse',
        kind: 'ellipse',
        x: 420,
        y: 190,
        width: 380,
        height: 380,
        rotationDeg: 0,
        fill: '#3B82F6',
        stroke: '#93C5FD',
        strokeWidth: 3,
        opacity: 0.92,
        cornerRadius: 0,
      },
      {
        id: createId(),
        name: 'Akzent-Kachel',
        kind: 'rect',
        x: 680,
        y: 260,
        width: 240,
        height: 180,
        rotationDeg: 0,
        fill: '#EC4899',
        stroke: '#FBCFE8',
        strokeWidth: 2,
        opacity: 0.85,
        cornerRadius: 24,
      },
    ],
  });
  renderVectorLayerToSurface(vectorLayer, width, height);
  vectorLayer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(vectorLayer.id);

  // Starter Pixelmaske layer (32x32 with crisp square pixel art)
  const pmSize = 32;
  const pixelMaskLayer = makeLayer('Pixelmaske 32×32', 'pixel-mask', {
    pixelMask: {
      gridWidth: pmSize,
      gridHeight: pmSize,
      showGrid: true,
    },
  });
  const pmSurface = sharedTextureManager.ensureSurface(pixelMaskLayer.id, pmSize, pmSize);
  seedStarterPixelMask(pmSurface.ctx);
  sharedTextureManager.markDirty(pixelMaskLayer.id);
  pixelMaskLayer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(
    pixelMaskLayer.id,
    44,
    true
  );

  // Top raster painting layer
  const paintLayer = makeLayer('Malebene 1', 'raster');
  sharedTextureManager.ensureSurface(paintLayer.id, width, height);
  sharedTextureManager.markDirty(paintLayer.id);
  paintLayer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(paintLayer.id);

  return {
    id: createId(),
    name: 'PixlForge_Studio.pxf',
    width,
    height,
    dpi: 72,
    bitDepth: 8,
    colorProfile: 'sRGB',
    backgroundColor: null,
    layers: [bgLayer, vectorLayer, pixelMaskLayer, paintLayer],
    activeLayerId: paintLayer.id,
    selectedLayerIds: [paintLayer.id],
    selectedVectorObjectId: null,
    guides: [],
    selection: null,
    dirty: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

const historyMap = new Map<string, HistoryManager>();

function getOrCreateHistory(docId: string): HistoryManager {
  let mgr = historyMap.get(docId);
  if (!mgr) {
    mgr = new HistoryManager(200, 256 * 1024 * 1024);
    historyMap.set(docId, mgr);
  }
  return mgr;
}

export interface CreateDocumentOptions {
  name: string;
  width: number;
  height: number;
  dpi: number;
  bitDepth: 8 | 16;
  colorProfile: DocumentColorProfile;
  backgroundColor: string | null;
}

interface DocumentStoreState {
  documents: PixlDocument[];
  activeDocumentId: string;
  historyRevision: number;
  renderNonce: number;

  getActiveDocument: () => PixlDocument | undefined;
  getHistorySnapshot: () => HistorySnapshot;
  bumpRenderNonce: () => void;

  createDocument: (opts: CreateDocumentOptions) => void;
  openAnyFileAsDocument: (file: File) => Promise<void>;
  hydrateAutosavedDocument: (doc: PixlDocument) => boolean;
  exportActiveAsPxf: () => Promise<void>;
  setActiveDocument: (docId: string) => void;
  closeDocument: (docId: string) => void;

  setActiveLayer: (layerId: string) => void;
  addRasterLayer: (name?: string) => string | null;
  addVectorLayer: (name?: string) => string | null;
  addPixelMaskLayer: (gridWidth: number, gridHeight: number, name?: string) => string | null;
  importPixelMaskLayer: (imageData: ImageData, name?: string) => string | null;
  replacePixelMaskLayerImage: (layerId: string, imageData: ImageData, label?: string) => void;
  resizePixelMaskLayer: (
    layerId: string,
    newWidth: number,
    newHeight: number,
    mode: PixelMaskResizeMode,
    offsetX: number,
    offsetY: number
  ) => void;
  togglePixelMaskGrid: (layerId: string) => void;
  addGroupLayer: (name?: string) => void;
  duplicateActiveLayer: () => void;
  deleteActiveLayer: () => void;
  toggleLayerVisibility: (layerId: string) => void;
  toggleLayerLock: (layerId: string, lockKey: keyof Layer['locked']) => void;
  setLayerBlendMode: (layerId: string, blendMode: BlendMode) => void;
  setLayerOpacity: (layerId: string, opacity: number) => void;
  setLayerFillOpacity: (layerId: string, fillOpacity: number) => void;
  renameLayer: (layerId: string, name: string) => void;
  moveLayerOrder: (layerId: string, direction: 'up' | 'down') => void;
  moveLayerPosition: (layerId: string, dx: number, dy: number, recordHistory?: boolean) => void;
  commitRasterStroke: (layerId: string, label: string, toolId: string, before: ImageData, after: ImageData) => void;

  selectVectorObject: (layerId: string | null, objectId: string | null) => void;
  addVectorObject: (layerId: string, obj: VectorObject, label?: string) => void;
  updateVectorObjectLive: (layerId: string, objectId: string, patch: Partial<VectorObject>) => void;
  commitVectorObjectsChange: (
    layerId: string,
    label: string,
    beforeObjects: VectorObject[],
    beforeSelectedId: string | null
  ) => void;
  deleteSelectedVectorObject: () => void;

  setSelection: (selection: SelectionState | null) => void;
  clearSelection: () => void;
  invertSelection: () => void;
  fillSelection: (color: RGBAColor) => void;
  copySelectionToNewLayer: () => void;
  deleteSelectionPixels: () => void;
  cropDocument: (x: number, y: number, width: number, height: number) => void;

  addGuide: (axis: Guide['axis'], position: number) => void;
  clearGuides: () => void;

  undo: () => void;
  redo: () => void;
  jumpToHistory: (index: number) => void;
}

const initialDoc = createInitialDocument();
getOrCreateHistory(initialDoc.id);

export const useDocumentStore = create<DocumentStoreState>()(
  immer((set, get) => {
    const createDocMutator = (docId: string): DocMutator => {
      return (fn) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === docId);
          if (doc) fn(doc);
          state.renderNonce += 1;
        });
      };
    };

    const syncHistory = () => {
      set((state) => {
        state.historyRevision += 1;
        state.renderNonce += 1;
      });
    };

    return {
      documents: [initialDoc],
      activeDocumentId: initialDoc.id,
      historyRevision: 0,
      renderNonce: 0,

      getActiveDocument: () => {
        const { documents, activeDocumentId } = get();
        return documents.find((d) => d.id === activeDocumentId);
      },

      getHistorySnapshot: () => {
        const docId = get().activeDocumentId;
        return getOrCreateHistory(docId).getSnapshot();
      },

      bumpRenderNonce: () => {
        set((state) => {
          state.renderNonce += 1;
        });
      },

      createDocument: (opts) => {
        const layer = makeLayer('Malebene 1', 'raster');
        const surface = sharedTextureManager.ensureSurface(layer.id, opts.width, opts.height);
        if (opts.backgroundColor) {
          surface.ctx.fillStyle = opts.backgroundColor;
          surface.ctx.fillRect(0, 0, opts.width, opts.height);
          sharedTextureManager.markDirty(layer.id);
        }
        layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(layer.id);

        const doc: PixlDocument = {
          id: createId(),
          name: opts.name.trim() || 'Unbenannt.pxf',
          width: opts.width,
          height: opts.height,
          dpi: opts.dpi,
          bitDepth: opts.bitDepth,
          colorProfile: opts.colorProfile,
          backgroundColor: opts.backgroundColor,
          layers: [layer],
          activeLayerId: layer.id,
          selectedLayerIds: [layer.id],
          selectedVectorObjectId: null,
          guides: [],
          selection: null,
          dirty: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        getOrCreateHistory(doc.id);
        set((state) => {
          state.documents.push(doc);
          state.activeDocumentId = doc.id;
          state.historyRevision += 1;
          state.renderNonce += 1;
        });
      },

      openAnyFileAsDocument: async (file) => {
        if (file.name.toLowerCase().endsWith('.pxf')) {
          const restored = await parsePxfFile(file);
          getOrCreateHistory(restored.id);
          set((state) => {
            state.documents.push(restored);
            state.activeDocumentId = restored.id;
            state.historyRevision += 1;
            state.renderNonce += 1;
          });
          return;
        }

        const bitmap = await createImageBitmap(file);
        try {
          const layer = makeLayer(file.name.replace(/\.[^.]+$/, '') || 'Bild', 'raster');
          const surface = sharedTextureManager.ensureSurface(layer.id, bitmap.width, bitmap.height);
          surface.ctx.drawImage(bitmap, 0, 0);
          sharedTextureManager.markDirty(layer.id);
          layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(layer.id);

          const doc: PixlDocument = {
            id: createId(),
            name: file.name,
            width: bitmap.width,
            height: bitmap.height,
            dpi: 72,
            bitDepth: 8,
            colorProfile: 'sRGB',
            backgroundColor: null,
            layers: [layer],
            activeLayerId: layer.id,
            selectedLayerIds: [layer.id],
            selectedVectorObjectId: null,
            guides: [],
            selection: null,
            dirty: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          getOrCreateHistory(doc.id);
          set((state) => {
            state.documents.push(doc);
            state.activeDocumentId = doc.id;
            state.historyRevision += 1;
            state.renderNonce += 1;
          });
        } finally {
          bitmap.close();
        }
      },

      hydrateAutosavedDocument: (restored) => {
        const state = get();
        // Only replace the untouched default starter document so we never overwrite active work
        const onlyInitialUntouched =
          state.documents.length === 1 &&
          state.documents[0]?.id === initialDoc.id &&
          !state.documents[0].dirty &&
          state.historyRevision === 0;

        if (!onlyInitialUntouched) {
          for (const layer of restored.layers) {
            sharedTextureManager.deleteLayer(layer.id);
          }
          return false;
        }

        const oldDoc = state.documents[0];
        if (oldDoc) {
          for (const layer of oldDoc.layers) {
            sharedTextureManager.deleteLayer(layer.id);
          }
          const oldHist = historyMap.get(oldDoc.id);
          oldHist?.clear();
          historyMap.delete(oldDoc.id);
        }

        getOrCreateHistory(restored.id);
        set((draft) => {
          draft.documents = [restored];
          draft.activeDocumentId = restored.id;
          draft.historyRevision += 1;
          draft.renderNonce += 1;
        });
        return true;
      },

      exportActiveAsPxf: async () => {
        const doc = get().getActiveDocument();
        if (!doc) return;
        const blob = await serializeDocumentToPxfBlob(doc);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const base = doc.name.replace(/\.[^.]+$/, '');
        a.download = `${base}.pxf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        set((state) => {
          const d = state.documents.find((x) => x.id === doc.id);
          if (d) {
            d.dirty = false;
            d.updatedAt = Date.now();
          }
        });
        const cleanDoc = get().documents.find((d) => d.id === doc.id);
        if (cleanDoc) {
          void saveLastProjectAutosave(cleanDoc);
        }
      },

      setActiveDocument: (docId) => {
        set((state) => {
          if (state.documents.some((d) => d.id === docId)) {
            state.activeDocumentId = docId;
            state.historyRevision += 1;
            state.renderNonce += 1;
          }
        });
      },

      closeDocument: (docId) => {
        const doc = get().documents.find((d) => d.id === docId);
        if (doc) {
          for (const layer of doc.layers) {
            sharedTextureManager.deleteLayer(layer.id);
          }
        }
        const mgr = historyMap.get(docId);
        mgr?.clear();
        historyMap.delete(docId);

        set((state) => {
          const idx = state.documents.findIndex((d) => d.id === docId);
          if (idx === -1) return;
          state.documents.splice(idx, 1);
          if (state.documents.length === 0) {
            const fresh = createInitialDocument();
            getOrCreateHistory(fresh.id);
            state.documents.push(fresh);
            state.activeDocumentId = fresh.id;
          } else if (state.activeDocumentId === docId) {
            const nextDoc = state.documents[Math.max(0, idx - 1)]!;
            state.activeDocumentId = nextDoc.id;
          }
          state.historyRevision += 1;
          state.renderNonce += 1;
        });
      },

      setActiveLayer: (layerId) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (doc && doc.layers.some((l) => l.id === layerId)) {
            doc.activeLayerId = layerId;
            doc.selectedLayerIds = [layerId];
            const l = doc.layers.find((x) => x.id === layerId);
            if (!l || (l.type !== 'vector' && l.type !== 'text' && l.type !== 'shape')) {
              doc.selectedVectorObjectId = null;
            }
          }
        });
      },

      addRasterLayer: (name) => {
        const doc = get().getActiveDocument();
        if (!doc) return null;
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        const insertIndex = idx === -1 ? doc.layers.length : idx + 1;
        const layer = makeLayer(name ?? `Malebene ${doc.layers.length + 1}`, 'raster');
        const emptyImg = new ImageData(doc.width, doc.height);
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          layer,
          insertIndex,
          emptyImg,
          `Neue Malebene: ${layer.name}`
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
        return layer.id;
      },

      addVectorLayer: (name) => {
        const doc = get().getActiveDocument();
        if (!doc) return null;
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        const insertIndex = idx === -1 ? doc.layers.length : idx + 1;
        const layer = makeLayer(name ?? `Vektorebene ${doc.layers.length + 1}`, 'vector', {
          vectorObjects: [],
        });
        const emptyImg = new ImageData(doc.width, doc.height);
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          layer,
          insertIndex,
          emptyImg,
          `Neue Vektorebene: ${layer.name}`
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
        return layer.id;
      },

      addPixelMaskLayer: (gridWidth, gridHeight, name) => {
        const doc = get().getActiveDocument();
        if (!doc) return null;
        const gw = Math.max(1, Math.min(2048, Math.round(gridWidth)));
        const gh = Math.max(1, Math.min(2048, Math.round(gridHeight)));
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        const insertIndex = idx === -1 ? doc.layers.length : idx + 1;
        const layer = makeLayer(name?.trim() || `Pixelmaske ${gw}×${gh}`, 'pixel-mask', {
          pixelMask: {
            gridWidth: gw,
            gridHeight: gh,
            showGrid: true,
          },
        });
        const emptyImg = new ImageData(gw, gh);
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          layer,
          insertIndex,
          emptyImg,
          `Neue Pixelmaske (${gw}×${gh})`
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
        return layer.id;
      },

      importPixelMaskLayer: (imageData, name) => {
        const doc = get().getActiveDocument();
        if (!doc) return null;
        const gw = Math.max(1, Math.min(2048, imageData.width));
        const gh = Math.max(1, Math.min(2048, imageData.height));
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        const insertIndex = idx === -1 ? doc.layers.length : idx + 1;
        const layer = makeLayer(name?.trim() || `Pixelmaske ${gw}×${gh}`, 'pixel-mask', {
          pixelMask: {
            gridWidth: gw,
            gridHeight: gh,
            showGrid: true,
          },
        });
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          layer,
          insertIndex,
          imageData,
          `Pixelmaske importiert: ${layer.name} (${gw}×${gh})`
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
        return layer.id;
      },

      replacePixelMaskLayerImage: (layerId, imageData, label) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer || layer.type !== 'pixel-mask') return;
        const cmd = new ReplacePixelMaskCommand(
          createDocMutator(doc.id),
          layerId,
          imageData,
          label
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      resizePixelMaskLayer: (layerId, newWidth, newHeight, mode, offsetX, offsetY) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer || layer.type !== 'pixel-mask') return;
        const cmd = new ResizePixelMaskCommand(
          createDocMutator(doc.id),
          layerId,
          newWidth,
          newHeight,
          mode,
          offsetX,
          offsetY
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      togglePixelMaskGrid: (layerId) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          const layer = doc?.layers.find((l) => l.id === layerId);
          if (doc && layer && layer.type === 'pixel-mask' && layer.pixelMask) {
            layer.pixelMask.showGrid = !layer.pixelMask.showGrid;
            doc.dirty = true;
            doc.updatedAt = Date.now();
            state.renderNonce += 1;
          }
        });
      },

      addGroupLayer: (name) => {
        const doc = get().getActiveDocument();
        if (!doc) return;
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        const insertIndex = idx === -1 ? doc.layers.length : idx + 1;
        const layer = makeLayer(name ?? `Gruppe ${doc.layers.length + 1}`, 'group');
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          layer,
          insertIndex,
          null,
          `Neue Gruppe: ${layer.name}`
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      duplicateActiveLayer: () => {
        const doc = get().getActiveDocument();
        if (!doc || !doc.activeLayerId) return;
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        if (idx === -1) return;
        const src = doc.layers[idx]!;
        const copy = makeLayer(`${src.name} Kopie`, src.type, {
          opacity: src.opacity,
          fillOpacity: src.fillOpacity,
          blendMode: src.blendMode,
          transform: { ...src.transform },
          pixelMask: src.pixelMask ? { ...src.pixelMask } : undefined,
          vectorObjects: src.vectorObjects
            ? src.vectorObjects.map((o) => ({ ...structuredClone(o), id: createId() }))
            : undefined,
        });
        const img = sharedTextureManager.cloneSurfaceData(src.id);
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          copy,
          idx + 1,
          img,
          `Ebene duplizieren: ${src.name}`
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      deleteActiveLayer: () => {
        const doc = get().getActiveDocument();
        if (!doc || !doc.activeLayerId || doc.layers.length <= 1) return;
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        if (idx === -1) return;
        const layer = doc.layers[idx]!;
        const cmd = new DeleteLayerCommand(createDocMutator(doc.id), layer, idx);
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      toggleLayerVisibility: (layerId) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer) return;
        const cmd = new UpdateLayerCommand(
          createDocMutator(doc.id),
          layerId,
          layer.visible ? `Ebene ausblenden: ${layer.name}` : `Ebene einblenden: ${layer.name}`,
          { visible: layer.visible },
          { visible: !layer.visible }
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      toggleLayerLock: (layerId, lockKey) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer) return;
        const nextLocked = { ...layer.locked, [lockKey]: !layer.locked[lockKey] };
        const cmd = new UpdateLayerCommand(
          createDocMutator(doc.id),
          layerId,
          `Ebenensperre: ${layer.name}`,
          { locked: layer.locked },
          { locked: nextLocked }
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      setLayerBlendMode: (layerId, blendMode) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer || layer.blendMode === blendMode) return;
        const cmd = new UpdateLayerCommand(
          createDocMutator(doc.id),
          layerId,
          `Mischmodus (${blendMode})`,
          { blendMode: layer.blendMode },
          { blendMode }
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      setLayerOpacity: (layerId, opacity) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer) return;
        const clamped = Math.max(0, Math.min(1, opacity));
        set((state) => {
          const d = state.documents.find((x) => x.id === doc.id);
          const l = d?.layers.find((x) => x.id === layerId);
          if (l) {
            l.opacity = clamped;
            if (d) d.dirty = true;
          }
          state.renderNonce += 1;
        });
      },

      setLayerFillOpacity: (layerId, fillOpacity) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer) return;
        const clamped = Math.max(0, Math.min(1, fillOpacity));
        set((state) => {
          const d = state.documents.find((x) => x.id === doc.id);
          const l = d?.layers.find((x) => x.id === layerId);
          if (l) {
            l.fillOpacity = clamped;
            if (d) d.dirty = true;
          }
          state.renderNonce += 1;
        });
      },

      renameLayer: (layerId, name) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        const trimmed = name.trim();
        if (!doc || !layer || !trimmed || trimmed === layer.name) return;
        const cmd = new UpdateLayerCommand(
          createDocMutator(doc.id),
          layerId,
          `Umbenennen: ${trimmed}`,
          { name: layer.name },
          { name: trimmed }
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      moveLayerOrder: (layerId, direction) => {
        const doc = get().getActiveDocument();
        if (!doc) return;
        const idx = doc.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return;
        const target = direction === 'up' ? idx + 1 : idx - 1;
        if (target < 0 || target >= doc.layers.length) return;
        const cmd = new ReorderLayerCommand(createDocMutator(doc.id), idx, target);
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      moveLayerPosition: (layerId, dx, dy, recordHistory = false) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer || layer.locked.all || layer.locked.position) return;
        if (!recordHistory) {
          set((state) => {
            const d = state.documents.find((x) => x.id === doc.id);
            const l = d?.layers.find((x) => x.id === layerId);
            if (l) {
              l.transform.x += dx;
              l.transform.y += dy;
              if (d) d.dirty = true;
            }
            state.renderNonce += 1;
          });
        } else {
          const beforeTransform = { ...layer.transform };
          const afterTransform = {
            ...layer.transform,
            x: Math.round(layer.transform.x + dx),
            y: Math.round(layer.transform.y + dy),
          };
          const cmd = new UpdateLayerCommand(
            createDocMutator(doc.id),
            layerId,
            `Verschieben: ${layer.name}`,
            { transform: beforeTransform },
            { transform: afterTransform }
          );
          getOrCreateHistory(doc.id).execute(cmd);
          syncHistory();
        }
      },

      commitRasterStroke: (layerId, label, toolId, before, after) => {
        const doc = get().getActiveDocument();
        if (!doc) return;
        const cmd = new RasterStrokeCommand(createDocMutator(doc.id), layerId, label, toolId, before, after);
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      selectVectorObject: (layerId, objectId) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (!doc) return;
          if (layerId && doc.layers.some((l) => l.id === layerId)) {
            doc.activeLayerId = layerId;
            doc.selectedLayerIds = [layerId];
          }
          doc.selectedVectorObjectId = objectId;
        });
      },

      addVectorObject: (layerId, obj, label) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer) return;
        const beforeObjs = structuredClone(layer.vectorObjects ?? []);
        const afterObjs = [...beforeObjs, structuredClone(obj)];

        set((state) => {
          const d = state.documents.find((x) => x.id === doc.id);
          const l = d?.layers.find((x) => x.id === layerId);
          if (d && l) {
            l.vectorObjects = afterObjs;
            renderVectorLayerToSurface(l, d.width, d.height);
            l.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(l.id);
            d.selectedVectorObjectId = obj.id;
          }
        });

        const freshDoc = get().getActiveDocument();
        const freshLayer = freshDoc?.layers.find((l) => l.id === layerId);
        if (!freshLayer) return;

        const cmd = new VectorObjectsCommand(
          createDocMutator(doc.id),
          layerId,
          label ?? `Vektor: ${obj.name}`,
          beforeObjs,
          freshLayer.vectorObjects ?? [],
          doc.selectedVectorObjectId,
          obj.id
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      updateVectorObjectLive: (layerId, objectId, patch) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          const layer = doc?.layers.find((l) => l.id === layerId);
          const obj = layer?.vectorObjects?.find((o) => o.id === objectId);
          if (!doc || !layer || !obj) return;
          Object.assign(obj, patch);
          renderVectorLayerToSurface(layer, doc.width, doc.height);
          layer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(layer.id);
          doc.dirty = true;
          state.renderNonce += 1;
        });
      },

      commitVectorObjectsChange: (layerId, label, beforeObjects, beforeSelectedId) => {
        const doc = get().getActiveDocument();
        const layer = doc?.layers.find((l) => l.id === layerId);
        if (!doc || !layer) return;
        const cmd = new VectorObjectsCommand(
          createDocMutator(doc.id),
          layerId,
          label,
          beforeObjects,
          layer.vectorObjects ?? [],
          beforeSelectedId,
          doc.selectedVectorObjectId
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      deleteSelectedVectorObject: () => {
        const doc = get().getActiveDocument();
        if (!doc || !doc.activeLayerId || !doc.selectedVectorObjectId) return;
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (!layer || !layer.vectorObjects) return;
        const beforeObjs = structuredClone(layer.vectorObjects);
        const afterObjs = beforeObjs.filter((o) => o.id !== doc.selectedVectorObjectId);
        if (afterObjs.length === beforeObjs.length) return;

        set((state) => {
          const d = state.documents.find((x) => x.id === doc.id);
          const l = d?.layers.find((x) => x.id === layer.id);
          if (d && l) {
            l.vectorObjects = afterObjs;
            renderVectorLayerToSurface(l, d.width, d.height);
            l.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(l.id);
            d.selectedVectorObjectId = null;
          }
        });

        const cmd = new VectorObjectsCommand(
          createDocMutator(doc.id),
          layer.id,
          'Vektorobjekt löschen',
          beforeObjs,
          afterObjs,
          doc.selectedVectorObjectId,
          null
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      setSelection: (selection) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (doc) doc.selection = selection;
        });
      },

      clearSelection: () => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (doc) doc.selection = null;
        });
      },

      deleteSelectionPixels: () => {
        const doc = get().getActiveDocument();
        if (!doc || !doc.activeLayerId || !doc.selection) return;
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (!layer || layer.type !== 'raster' || layer.locked.all || layer.locked.imagePixels) return;

        const surface = sharedTextureManager.getSurface(layer.id);
        if (!surface) return;
        const before = sharedTextureManager.cloneSurfaceData(layer.id);
        if (!before) return;

        const sel = doc.selection;
        const ctx = surface.ctx;
        ctx.save();
        if (sel.shape === 'mask' && sel.maskData && sel.maskWidth && sel.maskHeight) {
          const img = ctx.getImageData(0, 0, doc.width, doc.height);
          for (let i = 0; i < sel.maskData.length; i++) {
            if ((sel.maskData[i] ?? 0) > 127) {
              img.data[i * 4 + 3] = 0;
            }
          }
          ctx.putImageData(img, 0, 0);
        } else {
          ctx.beginPath();
          if (sel.shape === 'rect') {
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
          ctx.clearRect(0, 0, doc.width, doc.height);
        }
        ctx.restore();
        sharedTextureManager.markDirty(layer.id);
        const after = sharedTextureManager.cloneSurfaceData(layer.id);
        if (after) {
          get().commitRasterStroke(layer.id, 'Auswahl löschen', 'selection', before, after);
        }
      },

      cropDocument: (x, y, width, height) => {
        const doc = get().getActiveDocument();
        if (!doc) return;
        const cx = Math.max(0, Math.round(x));
        const cy = Math.max(0, Math.round(y));
        const cw = Math.max(1, Math.min(doc.width - cx, Math.round(width)));
        const ch = Math.max(1, Math.min(doc.height - cy, Math.round(height)));
        if (cw < 4 || ch < 4) return;
        const cmd = new CropDocumentCommand(createDocMutator(doc.id), doc, cx, cy, cw, ch);
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      invertSelection: () => {
        const doc = get().getActiveDocument();
        if (!doc || !doc.selection) return;
        const w = doc.width;
        const h = doc.height;
        const maskData = new Uint8Array(w * h);
        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (!isPointInSelection(doc.selection, x, y)) {
              maskData[y * w + x] = 255;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < minX || maxY < minY) {
          get().clearSelection();
          return;
        }
        get().setSelection({
          shape: 'mask',
          x: minX,
          y: minY,
          width: maxX - minX + 1,
          height: maxY - minY + 1,
          maskData,
          maskWidth: w,
          maskHeight: h,
        });
      },

      fillSelection: (color) => {
        const doc = get().getActiveDocument();
        if (!doc || !doc.activeLayerId || !doc.selection) return;
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (!layer || layer.type !== 'raster' || layer.locked.all || layer.locked.imagePixels) return;
        const surf = sharedTextureManager.getSurface(layer.id);
        const before = sharedTextureManager.cloneSurfaceData(layer.id);
        if (!surf || !before) return;

        const sel = doc.selection;
        if (sel.shape === 'mask' && sel.maskData && sel.maskWidth && sel.maskHeight) {
          const img = surf.ctx.getImageData(0, 0, doc.width, doc.height);
          const r = Math.round(color.r);
          const g = Math.round(color.g);
          const b = Math.round(color.b);
          const a = Math.round(color.a * 255);
          for (let i = 0; i < sel.maskData.length; i++) {
            if ((sel.maskData[i] ?? 0) > 127) {
              img.data[i * 4] = r;
              img.data[i * 4 + 1] = g;
              img.data[i * 4 + 2] = b;
              img.data[i * 4 + 3] = a;
            }
          }
          surf.ctx.putImageData(img, 0, 0);
        } else {
          surf.ctx.save();
          applySelectionClip(surf.ctx, sel);
          surf.ctx.fillStyle = rgbaToHex(color);
          surf.ctx.fillRect(0, 0, doc.width, doc.height);
          surf.ctx.restore();
        }
        sharedTextureManager.markDirty(layer.id);
        const after = sharedTextureManager.cloneSurfaceData(layer.id);
        if (after) {
          get().commitRasterStroke(layer.id, 'Auswahl füllen', 'selection', before, after);
        }
      },

      copySelectionToNewLayer: () => {
        const doc = get().getActiveDocument();
        if (!doc || !doc.activeLayerId || !doc.selection) return;
        const srcLayer = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (!srcLayer || srcLayer.type !== 'raster') return;
        const srcSurf = sharedTextureManager.getSurface(srcLayer.id);
        if (!srcSurf) return;

        const sel = doc.selection;
        const temp = document.createElement('canvas');
        temp.width = doc.width;
        temp.height = doc.height;
        const tctx = temp.getContext('2d');
        if (!tctx) return;

        if (sel.shape === 'mask' && sel.maskData && sel.maskWidth && sel.maskHeight) {
          const srcImg = srcSurf.ctx.getImageData(0, 0, doc.width, doc.height);
          const outImg = tctx.createImageData(doc.width, doc.height);
          for (let i = 0; i < sel.maskData.length; i++) {
            if ((sel.maskData[i] ?? 0) > 127) {
              outImg.data[i * 4] = srcImg.data[i * 4]!;
              outImg.data[i * 4 + 1] = srcImg.data[i * 4 + 1]!;
              outImg.data[i * 4 + 2] = srcImg.data[i * 4 + 2]!;
              outImg.data[i * 4 + 3] = srcImg.data[i * 4 + 3]!;
            }
          }
          tctx.putImageData(outImg, 0, 0);
        } else {
          tctx.save();
          applySelectionClip(tctx, sel);
          tctx.drawImage(srcSurf.canvas, srcLayer.transform.x, srcLayer.transform.y);
          tctx.restore();
        }

        const extracted = tctx.getImageData(0, 0, doc.width, doc.height);
        const idx = doc.layers.findIndex((l) => l.id === srcLayer.id);
        const newLayer = makeLayer(`Auswahl-Kopie`, 'raster');
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          newLayer,
          idx === -1 ? doc.layers.length : idx + 1,
          extracted,
          'Auswahl auf neue Ebene kopieren'
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
      },

      addGuide: (axis, position) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (!doc) return;
          doc.guides.push({ id: createId(), axis, position: Math.round(position) });
          doc.dirty = true;
          doc.updatedAt = Date.now();
          state.renderNonce += 1;
        });
      },

      clearGuides: () => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (!doc || doc.guides.length === 0) return;
          doc.guides = [];
          doc.dirty = true;
          doc.updatedAt = Date.now();
          state.renderNonce += 1;
        });
      },

      undo: () => {
        const docId = get().activeDocumentId;
        if (getOrCreateHistory(docId).undo()) {
          syncHistory();
        }
      },

      redo: () => {
        const docId = get().activeDocumentId;
        if (getOrCreateHistory(docId).redo()) {
          syncHistory();
        }
      },

      jumpToHistory: (index) => {
        const docId = get().activeDocumentId;
        getOrCreateHistory(docId).jumpTo(index);
        syncHistory();
      },
    };
  })
);
