import React, { useEffect } from 'react';
import { SHORTCUT_TO_TOOL } from './core/tools/toolRegistry';
import { useDocumentStore } from './store/documentStore';
import { useToolStore } from './store/toolStore';
import { useUIStore } from './store/uiStore';
import { MenuBar } from './components/layout/MenuBar';
import { OptionsBar } from './components/layout/OptionsBar';
import { Toolbar } from './components/layout/Toolbar';
import { StatusBar } from './components/layout/StatusBar';
import { Viewport } from './components/canvas/Viewport';
import { RightDock } from './components/panels/RightDock';
import { NewDocumentModal } from './components/modals/NewDocumentModal';
import { PrivacyModal } from './components/modals/PrivacyModal';

export const App: React.FC = () => {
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
        if (key === 'x') {
          toolStore.swapColors();
          return;
        }
        if (key === 'd') {
          toolStore.resetDefaultColors();
          return;
        }
        if (key === 'q') {
          toolStore.toggleQuickMask();
          return;
        }
        if (key === '[') {
          toolStore.updateBrush({ size: Math.max(1, toolStore.brush.size - 4) });
          return;
        }
        if (key === ']') {
          toolStore.updateBrush({ size: Math.min(500, toolStore.brush.size + 4) });
          return;
        }
        const mappedTool = SHORTCUT_TO_TOOL[key];
        if (mappedTool) {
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
        <RightDock />
      </div>

      <StatusBar />
      <NewDocumentModal />
      <PrivacyModal />
    </div>
  );
};

export default App;
