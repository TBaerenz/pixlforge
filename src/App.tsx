import React, { useEffect } from 'react';
import { SHORTCUT_TO_TOOL } from './core/tools/toolRegistry';
import {
  flushPendingAutosave,
  loadLastProjectAutosave,
  scheduleLastProjectAutosave,
} from './core/io/localPrivacy';
import { useDocumentStore } from './store/documentStore';
import { useToolStore } from './store/toolStore';
import { useUIStore } from './store/uiStore';
import { MenuBar } from './components/layout/MenuBar';
import { OptionsBar } from './components/layout/OptionsBar';
import { Toolbar } from './components/layout/Toolbar';
import { StatusBar } from './components/layout/StatusBar';
import { Viewport } from './components/canvas/Viewport';
import { RightDock } from './components/panels/RightDock';
import { PixelMaskColorPanel } from './components/panels/PixelMaskColorPanel';
import { NewDocumentModal } from './components/modals/NewDocumentModal';
import { PrivacyModal } from './components/modals/PrivacyModal';
import { CreatePixelMaskModal } from './components/modals/CreatePixelMaskModal';
import { AddLayerModal } from './components/modals/AddLayerModal';
import { PixelMaskResizeModal } from './components/modals/PixelMaskResizeModal';
import { ImportPixelMaskModal } from './components/modals/ImportPixelMaskModal';

let autosaveRestoreStarted = false;
const initialStarterDocId = useDocumentStore.getState().activeDocumentId;

export const App: React.FC = () => {
  // Restore last cached project once on startup & set up autosave + unsaved-changes guard
  useEffect(() => {
    let ignoreHydrateEvent = false;

    if (!autosaveRestoreStarted) {
      autosaveRestoreStarted = true;
      void loadLastProjectAutosave().then((cached) => {
        if (!cached) return;
        ignoreHydrateEvent = true;
        try {
          const applied = useDocumentStore.getState().hydrateAutosavedDocument(cached.doc);
          if (applied) {
            setTimeout(() => {
              useUIStore.getState().fitToScreen(cached.doc.width, cached.doc.height);
            }, 60);
            useUIStore
              .getState()
              .setStatusNotification(
                `Letztes Projekt aus dem Browser-Cache wiederhergestellt: ${cached.doc.name}`
              );
          }
        } finally {
          ignoreHydrateEvent = false;
        }
      });
    }

    let prevRenderNonce = useDocumentStore.getState().renderNonce;
    let prevActiveDocId = useDocumentStore.getState().activeDocumentId;
    let prevDocCount = useDocumentStore.getState().documents.length;

    const unsubscribe = useDocumentStore.subscribe((state) => {
      const changed =
        state.renderNonce !== prevRenderNonce ||
        state.activeDocumentId !== prevActiveDocId ||
        state.documents.length !== prevDocCount;

      prevRenderNonce = state.renderNonce;
      prevActiveDocId = state.activeDocumentId;
      prevDocCount = state.documents.length;

      if (!changed || ignoreHydrateEvent) return;

      const activeDoc = state.documents.find((d) => d.id === state.activeDocumentId);
      if (!activeDoc) return;

      // Avoid overwriting IndexedDB with the untouched default starter document before any edit
      if (activeDoc.id === initialStarterDocId && !activeDoc.dirty && state.documents.length === 1) {
        return;
      }

      scheduleLastProjectAutosave(() => useDocumentStore.getState().getActiveDocument(), 800);
    });

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const state = useDocumentStore.getState();
      const activeDoc = state.documents.find((d) => d.id === state.activeDocumentId);
      flushPendingAutosave(activeDoc);

      const hasUnsavedChanges = state.documents.some((d) => d.dirty);
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const onPageHide = () => {
      const activeDoc = useDocumentStore.getState().getActiveDocument();
      flushPendingAutosave(activeDoc);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const activeDoc = useDocumentStore.getState().getActiveDocument();
        flushPendingAutosave(activeDoc);
      }
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Automatically restrict active tool to Brush when switching onto a Pixelmaske layer
  useEffect(() => {
    const syncPixelMaskTool = () => {
      const doc = useDocumentStore.getState().getActiveDocument();
      const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
      if (layer?.type === 'pixel-mask') {
        const toolState = useToolStore.getState();
        if (toolState.activeTool !== 'brush' && toolState.activeTool !== 'shape-rect') {
          toolState.setActiveTool('brush');
        }
      }
    };
    syncPixelMaskTool();
    let prevDocId = useDocumentStore.getState().activeDocumentId;
    let prevLayerId = useDocumentStore.getState().getActiveDocument()?.activeLayerId ?? null;
    return useDocumentStore.subscribe((state) => {
      const doc = state.documents.find((d) => d.id === state.activeDocumentId);
      const currLayerId = doc?.activeLayerId ?? null;
      if (state.activeDocumentId !== prevDocId || currLayerId !== prevLayerId) {
        prevDocId = state.activeDocumentId;
        prevLayerId = currLayerId;
        syncPixelMaskTool();
      }
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const uiStore = useUIStore.getState();

      // Escape ALWAYS closes the currently open modal, regardless of input focus
      if (e.key === 'Escape' && uiStore.activeModal !== 'none') {
        e.preventDefault();
        uiStore.setActiveModal('none');
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const docStore = useDocumentStore.getState();
      const toolStore = useToolStore.getState();
      const activeDoc = docStore.getActiveDocument();

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        docStore.undo();
        return;
      }
      if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) {
        e.preventDefault();
        docStore.redo();
        return;
      }
      if (mod && key === 'o' && !e.shiftKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('pixlforge:open-file'));
        return;
      }
      if (mod && key === 's' && e.shiftKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('pixlforge:export-png'));
        return;
      }
      if (mod && key === 's' && !e.shiftKey) {
        e.preventDefault();
        void docStore.exportActiveAsPxf();
        uiStore.setStatusNotification('Projekt (.pxf) mit allen Ebenen lokal gespeichert.');
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        if (activeDoc) {
          docStore.setSelection({
            shape: 'rect',
            x: 0,
            y: 0,
            width: activeDoc.width,
            height: activeDoc.height,
          });
        }
        return;
      }
      if (mod && key === 'i' && e.shiftKey) {
        e.preventDefault();
        docStore.invertSelection();
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        docStore.clearSelection();
        return;
      }
      if (mod && key === 'n' && e.shiftKey) {
        e.preventDefault();
        docStore.addRasterLayer();
        return;
      }
      if (mod && key === 'n') {
        e.preventDefault();
        uiStore.setActiveModal('new-document');
        return;
      }
      if (mod && key === 'j') {
        e.preventDefault();
        if (activeDoc?.selection) {
          docStore.copySelectionToNewLayer();
        } else {
          docStore.duplicateActiveLayer();
        }
        return;
      }
      if (mod && key === 'r') {
        e.preventDefault();
        uiStore.toggleRulers();
        return;
      }
      if (mod && key === '0') {
        e.preventDefault();
        if (activeDoc) uiStore.fitToScreen(activeDoc.width, activeDoc.height);
        return;
      }
      if (mod && key === '1') {
        e.preventDefault();
        uiStore.resetZoom100();
        return;
      }
      if (mod && (key === '=' || key === '+')) {
        e.preventDefault();
        uiStore.zoomByFactor(1.25);
        return;
      }
      if (mod && key === '-') {
        e.preventDefault();
        uiStore.zoomByFactor(0.8);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeDoc?.selectedVectorObjectId) {
          e.preventDefault();
          docStore.deleteSelectedVectorObject();
          return;
        }
        if (activeDoc?.selection) {
          e.preventDefault();
          docStore.deleteSelectionPixels();
          return;
        }
      }

      if (!mod && !e.altKey) {
        const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;
        const isPixelMask = activeLayer?.type === 'pixel-mask';

        if (key === 'x') {
          toolStore.swapColors();
          return;
        }
        if (key === 'd') {
          toolStore.resetDefaultColors();
          return;
        }
        if (key === 'q') {
          if (!isPixelMask) toolStore.toggleQuickMask();
          return;
        }
        if (key === '[') {
          if (isPixelMask) {
            toolStore.setPixelMaskBrushSize(Math.max(1, toolStore.pixelMaskBrushSize - 1));
          } else {
            toolStore.updateBrush({ size: Math.max(1, toolStore.brush.size - 4) });
          }
          return;
        }
        if (key === ']') {
          if (isPixelMask) {
            toolStore.setPixelMaskBrushSize(Math.min(64, toolStore.pixelMaskBrushSize + 1));
          } else {
            toolStore.updateBrush({ size: Math.min(500, toolStore.brush.size + 4) });
          }
          return;
        }
        const mappedTool = SHORTCUT_TO_TOOL[key];
        if (mappedTool) {
          if (isPixelMask && mappedTool !== 'brush' && mappedTool !== 'shape-rect') {
            return;
          }
          toolStore.setActiveTool(mappedTool);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#141416] text-[#ececef] overflow-hidden">
      <MenuBar />
      <OptionsBar />

      <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden">
        <Toolbar />
        <Viewport />
        <PixelMaskColorPanel />
        <RightDock />
      </div>

      <StatusBar />
      <NewDocumentModal />
      <PrivacyModal />
      <AddLayerModal />
      <CreatePixelMaskModal />
      <PixelMaskResizeModal />
      <ImportPixelMaskModal />
    </div>
  );
};

export default App;
