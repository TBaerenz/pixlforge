import React, { useEffect, useRef, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Redo2, ShieldCheck, Undo2 } from 'lucide-react';
import { useDocumentStore } from '../../store/documentStore';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';
import { sharedTextureManager } from '../../core/engine/TextureManager';
import { getPixelMaskDocRect } from '../../core/engine/pixelMaskOps';

interface MenuItemProps {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  onSelect: () => void;
}

function MenuItem({ label, shortcut, disabled, checked, onSelect }: MenuItemProps) {
  return (
    <DropdownMenu.Item
      disabled={disabled}
      onSelect={onSelect}
      className="flex items-center justify-between gap-6 px-2.5 py-1.5 text-[12px] text-[#e4e4e7] rounded-sm outline-none cursor-pointer data-[highlighted]:bg-[#3b82f6] data-[highlighted]:text-white data-[disabled]:opacity-40 data-[disabled]:pointer-events-none"
    >
      <span className="flex items-center gap-2 whitespace-nowrap">
        <span className="w-3 text-center text-[11px]">{checked ? '✓' : ''}</span>
        {label}
      </span>
      {shortcut && (
        <span className="text-[11px] font-mono-tabular opacity-65 whitespace-nowrap">
          {shortcut}
        </span>
      )}
    </DropdownMenu.Item>
  );
}

function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-[#34343c]" />;
}

const triggerClass =
  'px-2.5 py-1 text-[12px] font-medium text-[#d4d4d8] hover:text-white hover:bg-[#2a2a30] data-[state=open]:bg-[#2a2a30] data-[state=open]:text-white rounded-sm outline-none transition-colors whitespace-nowrap shrink-0 cursor-pointer';

const contentClass =
  'z-50 min-w-[250px] bg-[#212126] border border-[#3a3a44] rounded-md p-1 shadow-xl';

export const MenuBar: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const documents = useDocumentStore((s) => s.documents);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const historyRevision = useDocumentStore((s) => s.historyRevision);
  const getHistorySnapshot = useDocumentStore((s) => s.getHistorySnapshot);
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);
  const closeDocument = useDocumentStore((s) => s.closeDocument);
  const openAnyFileAsDocument = useDocumentStore((s) => s.openAnyFileAsDocument);
  const exportActiveAsPxf = useDocumentStore((s) => s.exportActiveAsPxf);
  const addRasterLayer = useDocumentStore((s) => s.addRasterLayer);
  const addVectorLayer = useDocumentStore((s) => s.addVectorLayer);
  const addGroupLayer = useDocumentStore((s) => s.addGroupLayer);
  const duplicateActiveLayer = useDocumentStore((s) => s.duplicateActiveLayer);
  const deleteActiveLayer = useDocumentStore((s) => s.deleteActiveLayer);
  const clearSelection = useDocumentStore((s) => s.clearSelection);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const invertSelection = useDocumentStore((s) => s.invertSelection);
  const fillSelection = useDocumentStore((s) => s.fillSelection);
  const copySelectionToNewLayer = useDocumentStore((s) => s.copySelectionToNewLayer);
  const deleteSelectionPixels = useDocumentStore((s) => s.deleteSelectionPixels);
  const cropDocument = useDocumentStore((s) => s.cropDocument);
  const clearGuides = useDocumentStore((s) => s.clearGuides);

  const setActiveTool = useToolStore((s) => s.setActiveTool);
  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const swapColors = useToolStore((s) => s.swapColors);
  const resetDefaultColors = useToolStore((s) => s.resetDefaultColors);

  const showRulers = useUIStore((s) => s.showRulers);
  const showGuides = useUIStore((s) => s.showGuides);
  const snapToGuides = useUIStore((s) => s.snapToGuides);
  const showPixelGrid = useUIStore((s) => s.showPixelGrid);
  const rightDockOpen = useUIStore((s) => s.rightDockOpen);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const openImportPixelMaskModal = useUIStore((s) => s.openImportPixelMaskModal);
  const zoomByFactor = useUIStore((s) => s.zoomByFactor);
  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const resetZoom100 = useUIStore((s) => s.resetZoom100);
  const toggleRulers = useUIStore((s) => s.toggleRulers);
  const toggleGuides = useUIStore((s) => s.toggleGuides);
  const toggleSnapToGuides = useUIStore((s) => s.toggleSnapToGuides);
  const togglePixelGrid = useUIStore((s) => s.togglePixelGrid);
  const setRightDockOpen = useUIStore((s) => s.setRightDockOpen);
  const setActiveRightTab = useUIStore((s) => s.setActiveRightTab);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);

  void historyRevision;
  const historySnap = getHistorySnapshot();
  const activeDoc = documents.find((d) => d.id === activeDocumentId);
  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;
  const isPixelMask = activeLayer?.type === 'pixel-mask';
  const isRasterLayer = activeLayer?.type === 'raster';

  const handleOpenFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await openAnyFileAsDocument(file);
      const doc = useDocumentStore.getState().getActiveDocument();
      if (doc) fitToScreen(doc.width, doc.height);
      setStatusNotification(`Lokal geöffnet: ${file.name}`);
    } catch {
      setStatusNotification('Datei konnte nicht lokal dekodiert werden.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportFlat = (format: 'image/png' | 'image/jpeg') => {
    if (!activeDoc) return;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = activeDoc.width;
    outCanvas.height = activeDoc.height;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    if (format === 'image/jpeg') {
      ctx.fillStyle = activeDoc.backgroundColor ?? '#18181b';
      ctx.fillRect(0, 0, activeDoc.width, activeDoc.height);
    } else if (activeDoc.backgroundColor) {
      ctx.fillStyle = activeDoc.backgroundColor;
      ctx.fillRect(0, 0, activeDoc.width, activeDoc.height);
    }

    for (const layer of activeDoc.layers) {
      if (!layer.visible || layer.type === 'group') continue;
      const surface = sharedTextureManager.getSurface(layer.id);
      if (!surface) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity * layer.fillOpacity;
      if (layer.type === 'pixel-mask' && layer.pixelMask) {
        const rect = getPixelMaskDocRect(
          activeDoc.width,
          activeDoc.height,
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
      ctx.restore();
    }

    outCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const baseName = activeDoc.name.replace(/\.[^.]+$/, '');
        a.download = `${baseName}_clean.${format === 'image/png' ? 'png' : 'jpg'}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatusNotification(
          `${format === 'image/png' ? 'PNG' : 'JPEG'} lokal ohne EXIF-Metadaten exportiert.`
        );
      },
      format,
      0.92
    );
  };

  const handleSavePxf = async () => {
    await exportActiveAsPxf();
    setStatusNotification('Bearbeitbare Projektdatei (.pxf) mit allen Ebenen lokal gespeichert.');
  };

  useEffect(() => {
    const onOpenFile = () => fileInputRef.current?.click();
    const onExportPng = () => handleExportFlat('image/png');
    window.addEventListener('pixlforge:open-file', onOpenFile);
    window.addEventListener('pixlforge:export-png', onExportPng);
    return () => {
      window.removeEventListener('pixlforge:open-file', onOpenFile);
      window.removeEventListener('pixlforge:export-png', onExportPng);
    };
  });

  const menuProps = (id: string) => ({
    open: openMenu === id,
    onOpenChange: (next: boolean) => {
      setOpenMenu((curr) => (next ? id : curr === id ? null : curr));
    },
    modal: false,
  });

  const onTabMouseEnter = (id: string) => {
    if (openMenu !== null && openMenu !== id) {
      setOpenMenu(id);
    }
  };

  const closeAndRun = (fn: () => void) => () => {
    setOpenMenu(null);
    fn();
  };

  return (
    <header className="h-9 bg-[#1b1b1f] border-b border-[#34343c] px-2 flex items-center justify-between select-none shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pxf,image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleOpenFiles}
        className="hidden"
      />

      <div className="flex items-center gap-1 min-w-0">
        <div className="flex items-center gap-2 pr-2 mr-1 border-r border-[#34343c] shrink-0">
          <div className="w-5 h-5 rounded-sm bg-[#3b82f6] flex items-center justify-center text-[11px] font-bold text-white tracking-tight">
            Px
          </div>
          <span className="text-[13px] font-semibold tracking-tight text-[#f4f4f5] whitespace-nowrap">
            PixlForge
          </span>
        </div>

        <nav className="flex items-center gap-0.5 overflow-x-auto">
          {/* Datei */}
          <DropdownMenu.Root {...menuProps('file')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('file')}
              className={triggerClass}
            >
              Datei
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Neu..."
                  shortcut="Strg+N"
                  onSelect={closeAndRun(() => setActiveModal('new-document'))}
                />
                <MenuItem
                  label="Öffnen (Bild oder .pxf Projekt)..."
                  shortcut="Strg+O"
                  onSelect={closeAndRun(() => fileInputRef.current?.click())}
                />
                <MenuItem
                  label="Pixeldatei / Bild in Pixelmaske..."
                  onSelect={closeAndRun(() => openImportPixelMaskModal(null))}
                />
                <MenuSeparator />
                <MenuItem
                  label="Projekt speichern (.pxf, bearbeitbar)"
                  shortcut="Strg+S"
                  disabled={!activeDoc}
                  onSelect={closeAndRun(() => {
                    void handleSavePxf();
                  })}
                />
                <MenuItem
                  label="Exportieren als PNG (EXIF-frei)"
                  shortcut="Strg+Shift+S"
                  disabled={!activeDoc}
                  onSelect={closeAndRun(() => handleExportFlat('image/png'))}
                />
                <MenuItem
                  label="Exportieren als JPEG (EXIF-frei)"
                  disabled={!activeDoc}
                  onSelect={closeAndRun(() => handleExportFlat('image/jpeg'))}
                />
                <MenuSeparator />
                <MenuItem
                  label="Dokument schließen"
                  shortcut="Strg+W"
                  disabled={!activeDoc}
                  onSelect={closeAndRun(() => activeDoc && closeDocument(activeDoc.id))}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Bearbeiten */}
          <DropdownMenu.Root {...menuProps('edit')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('edit')}
              className={triggerClass}
            >
              Bearbeiten
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Rückgängig"
                  shortcut="Strg+Z"
                  disabled={!historySnap.canUndo}
                  onSelect={closeAndRun(undo)}
                />
                <MenuItem
                  label="Wiederholen"
                  shortcut="Strg+Y"
                  disabled={!historySnap.canRedo}
                  onSelect={closeAndRun(redo)}
                />
                <MenuSeparator />
                <MenuItem
                  label="Vorder-/Hintergrundfarbe tauschen"
                  shortcut="X"
                  onSelect={closeAndRun(swapColors)}
                />
                <MenuItem
                  label="Standardfarben (S/W)"
                  shortcut="D"
                  onSelect={closeAndRun(resetDefaultColors)}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Bild */}
          <DropdownMenu.Root {...menuProps('image')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('image')}
              className={triggerClass}
            >
              Bild
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Freistellen / Zuschneiden"
                  shortcut="C"
                  disabled={!activeDoc || isPixelMask}
                  onSelect={closeAndRun(() => setActiveTool('crop'))}
                />
                <MenuItem
                  label="Dokument-Eigenschaften"
                  onSelect={closeAndRun(() => setActiveRightTab('properties'))}
                />
                <MenuItem
                  label="Histogramm & Info"
                  onSelect={closeAndRun(() => setActiveRightTab('info'))}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Ebene */}
          <DropdownMenu.Root {...menuProps('layer')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('layer')}
              className={triggerClass}
            >
              Ebene
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Neue Malebene (Raster)"
                  shortcut="Strg+Shift+N"
                  onSelect={closeAndRun(() => {
                    addRasterLayer();
                  })}
                />
                <MenuItem
                  label="Neue Vektorebene"
                  onSelect={closeAndRun(() => {
                    addVectorLayer();
                  })}
                />
                <MenuItem
                  label="Neue Pixelmaske..."
                  onSelect={closeAndRun(() => setActiveModal('create-pixel-mask'))}
                />
                <MenuItem
                  label="Pixeldatei / Bild importieren..."
                  onSelect={closeAndRun(() => openImportPixelMaskModal(null))}
                />
                <MenuItem
                  label="Neue Gruppe"
                  onSelect={closeAndRun(() => addGroupLayer())}
                />
                <MenuItem
                  label="Ebene duplizieren"
                  shortcut="Strg+J"
                  disabled={!activeLayer}
                  onSelect={closeAndRun(duplicateActiveLayer)}
                />
                <MenuSeparator />
                <MenuItem
                  label="Aktive Ebene löschen"
                  disabled={!activeDoc || !activeLayer || activeDoc.layers.length <= 1}
                  onSelect={closeAndRun(deleteActiveLayer)}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Text */}
          <DropdownMenu.Root {...menuProps('text')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('text')}
              className={triggerClass}
            >
              Text
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Textwerkzeug aktivieren"
                  shortcut="T"
                  disabled={!activeDoc || isPixelMask}
                  onSelect={closeAndRun(() => setActiveTool('text'))}
                />
                <MenuItem
                  label="Datenschutz & Schriften-Info"
                  onSelect={closeAndRun(() => setActiveModal('privacy'))}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Auswahl */}
          <DropdownMenu.Root {...menuProps('select')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('select')}
              className={triggerClass}
            >
              Auswahl
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Alles auswählen"
                  shortcut="Strg+A"
                  disabled={!activeDoc}
                  onSelect={closeAndRun(() =>
                    activeDoc &&
                    setSelection({
                      shape: 'rect',
                      x: 0,
                      y: 0,
                      width: activeDoc.width,
                      height: activeDoc.height,
                    })
                  )}
                />
                <MenuItem
                  label="Auswahl aufheben"
                  shortcut="Strg+D"
                  disabled={!activeDoc?.selection}
                  onSelect={closeAndRun(clearSelection)}
                />
                <MenuItem
                  label="Auswahl umkehren"
                  shortcut="Strg+Shift+I"
                  disabled={!activeDoc?.selection}
                  onSelect={closeAndRun(invertSelection)}
                />
                <MenuSeparator />
                <MenuItem
                  label="Auswahl mit Vordergrundfarbe füllen"
                  disabled={!activeDoc?.selection || !isRasterLayer}
                  onSelect={closeAndRun(() => fillSelection(foregroundColor))}
                />
                <MenuItem
                  label="Auswahl auf neue Ebene kopieren"
                  shortcut="Strg+J"
                  disabled={!activeDoc?.selection || !isRasterLayer}
                  onSelect={closeAndRun(copySelectionToNewLayer)}
                />
                <MenuItem
                  label="Auf Auswahl zuschneiden"
                  disabled={!activeDoc?.selection || activeDoc.selection.width < 4 || activeDoc.selection.height < 4}
                  onSelect={closeAndRun(() => {
                    const s = activeDoc?.selection;
                    if (s && s.width >= 4 && s.height >= 4) {
                      cropDocument(s.x, s.y, s.width, s.height);
                      setTimeout(() => fitToScreen(s.width, s.height), 25);
                    }
                  })}
                />
                <MenuItem
                  label="Auswahl-Pixel löschen"
                  shortcut="Entf"
                  disabled={!activeDoc?.selection || !isRasterLayer}
                  onSelect={closeAndRun(deleteSelectionPixels)}
                />
                <MenuSeparator />
                <MenuItem
                  label="Auswahlrechteck"
                  shortcut="M"
                  disabled={!activeDoc || isPixelMask}
                  onSelect={closeAndRun(() => setActiveTool('marquee-rect'))}
                />
                <MenuItem
                  label="Lasso"
                  shortcut="L"
                  disabled={!activeDoc || isPixelMask}
                  onSelect={closeAndRun(() => setActiveTool('lasso'))}
                />
                <MenuItem
                  label="Zauberstab"
                  shortcut="W"
                  disabled={!activeDoc || isPixelMask}
                  onSelect={closeAndRun(() => setActiveTool('magic-wand'))}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Filter */}
          <DropdownMenu.Root {...menuProps('filter')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('filter')}
              className={triggerClass}
            >
              Filter
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Live-Mischmodi (27 GLSL-Shader)"
                  onSelect={closeAndRun(() => setActiveRightTab('layers'))}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Ansicht */}
          <DropdownMenu.Root {...menuProps('view')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('view')}
              className={triggerClass}
            >
              Ansicht
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Einzoomen"
                  shortcut="Strg++"
                  onSelect={closeAndRun(() => zoomByFactor(1.25))}
                />
                <MenuItem
                  label="Auszoomen"
                  shortcut="Strg+-"
                  onSelect={closeAndRun(() => zoomByFactor(0.8))}
                />
                <MenuItem
                  label="An Bildschirm anpassen"
                  shortcut="Strg+0"
                  onSelect={closeAndRun(() => activeDoc && fitToScreen(activeDoc.width, activeDoc.height))}
                />
                <MenuItem
                  label="Tatsächliche Pixel (100%)"
                  shortcut="Strg+1"
                  onSelect={closeAndRun(resetZoom100)}
                />
                <MenuSeparator />
                <MenuItem
                  label="Lineale"
                  shortcut="Strg+R"
                  checked={showRulers}
                  onSelect={closeAndRun(toggleRulers)}
                />
                <MenuItem
                  label="Hilfslinien einblenden"
                  checked={showGuides}
                  onSelect={closeAndRun(toggleGuides)}
                />
                <MenuItem
                  label="An Hilfslinien ausrichten"
                  checked={snapToGuides}
                  onSelect={closeAndRun(toggleSnapToGuides)}
                />
                <MenuItem
                  label="Hilfslinien löschen"
                  disabled={!activeDoc || activeDoc.guides.length === 0}
                  onSelect={closeAndRun(clearGuides)}
                />
                <MenuItem
                  label="Pixelraster"
                  checked={showPixelGrid}
                  onSelect={closeAndRun(togglePixelGrid)}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Fenster */}
          <DropdownMenu.Root {...menuProps('window')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('window')}
              className={triggerClass}
            >
              Fenster
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Ebenen" onSelect={closeAndRun(() => setActiveRightTab('layers'))} />
                <MenuItem label="Protokoll" onSelect={closeAndRun(() => setActiveRightTab('history'))} />
                <MenuItem
                  label="Eigenschaften"
                  onSelect={closeAndRun(() => setActiveRightTab('properties'))}
                />
                <MenuItem label="Farbe" onSelect={closeAndRun(() => setActiveRightTab('color'))} />
                <MenuItem
                  label="Info & Histogramm"
                  onSelect={closeAndRun(() => setActiveRightTab('info'))}
                />
                <MenuSeparator />
                <MenuItem
                  label="Rechtes Dock anzeigen"
                  checked={rightDockOpen}
                  onSelect={closeAndRun(() => setRightDockOpen(!rightDockOpen))}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Hilfe */}
          <DropdownMenu.Root {...menuProps('help')}>
            <DropdownMenu.Trigger
              onMouseEnter={() => onTabMouseEnter('help')}
              className={triggerClass}
            >
              Hilfe
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Datenschutz & 100% Offline-Status"
                  onSelect={closeAndRun(() => setActiveModal('privacy'))}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </nav>
      </div>

      {/* Right actions: Undo / Redo Arrows + DSGVO */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-0.5 pr-1.5 mr-0.5 border-r border-[#34343c]">
          <button
            type="button"
            disabled={!historySnap.canUndo}
            onClick={undo}
            title="Rückgängig (Strg+Z)"
            aria-label="Rückgängig"
            className="p-1.5 rounded-sm text-[#d4d4d8] hover:text-white hover:bg-[#2a2a30] disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!historySnap.canRedo}
            onClick={redo}
            title="Wiederholen (Strg+Y / Strg+Shift+Z)"
            aria-label="Wiederholen"
            className="p-1.5 rounded-sm text-[#d4d4d8] hover:text-white hover:bg-[#2a2a30] disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveModal('privacy')}
          className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#d4d4d8] hover:text-white bg-[#27272c] hover:bg-[#32323a] border border-[#34343c] rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Datenschutz & Offline-Verifikation öffnen"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#60a5fa]" />
          <span>100% Lokal / DSGVO</span>
        </button>
      </div>
    </header>
  );
};
