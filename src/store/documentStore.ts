import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type {
  BlendMode,
  DocumentColorProfile,
  Guide,
  Layer,
  LayerType,
  PixlDocument,
} from '../types';
import { HistoryManager, type HistorySnapshot } from '../core/history/HistoryManager';
import {
  AddLayerCommand,
  DeleteLayerCommand,
  RasterStrokeCommand,
  ReorderLayerCommand,
  UpdateLayerCommand,
  type DocMutator,
} from '../core/history/commands';
import { seedStarterLayers, sharedTextureManager } from '../core/engine/TextureManager';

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
    pixelRevision: 1,
    ...overrides,
  };
}

function createInitialDocument(): PixlDocument {
  const width = 1280;
  const height = 800;
  const bgLayer = makeLayer('Hintergrund', 'raster');
  const artLayer = makeLayer('Komposition 1', 'raster');

  seedStarterLayers(width, height, bgLayer.id, artLayer.id);
  bgLayer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(bgLayer.id);
  artLayer.thumbnailDataUrl = sharedTextureManager.generateLayerThumbnail(artLayer.id);

  return {
    id: createId(),
    name: 'PixlForge_Studio.pxf',
    width,
    height,
    dpi: 72,
    bitDepth: 8,
    colorProfile: 'sRGB',
    backgroundColor: null,
    layers: [bgLayer, artLayer],
    activeLayerId: artLayer.id,
    selectedLayerIds: [artLayer.id],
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
  openImageAsDocument: (file: File) => Promise<void>;
  setActiveDocument: (docId: string) => void;
  closeDocument: (docId: string) => void;

  setActiveLayer: (layerId: string) => void;
  addRasterLayer: (name?: string) => void;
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
        const layer = makeLayer('Ebene 1', 'raster');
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

      openImageAsDocument: async (file) => {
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
          }
        });
      },

      addRasterLayer: (name) => {
        const doc = get().getActiveDocument();
        if (!doc) return;
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        const insertIndex = idx === -1 ? doc.layers.length : idx + 1;
        const layer = makeLayer(name ?? `Ebene ${doc.layers.length + 1}`, 'raster');
        const emptyImg = new ImageData(doc.width, doc.height);
        const cmd = new AddLayerCommand(
          createDocMutator(doc.id),
          layer,
          insertIndex,
          emptyImg,
          `Neue Ebene: ${layer.name}`
        );
        getOrCreateHistory(doc.id).execute(cmd);
        syncHistory();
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

      addGuide: (axis, position) => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (!doc) return;
          doc.guides.push({ id: createId(), axis, position: Math.round(position) });
        });
      },

      clearGuides: () => {
        set((state) => {
          const doc = state.documents.find((d) => d.id === state.activeDocumentId);
          if (doc) doc.guides = [];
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
