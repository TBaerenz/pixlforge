import React, { useRef } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ShieldCheck } from 'lucide-react';
import { useDocumentStore } from '../../store/documentStore';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';
import { sharedTextureManager } from '../../core/engine/TextureManager';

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
  'z-50 min-w-[230px] bg-[#212126] border border-[#3a3a44] rounded-md p-1 shadow-xl';

export const MenuBar: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const documents = useDocumentStore((s) => s.documents);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const historyRevision = useDocumentStore((s) => s.historyRevision);
  const getHistorySnapshot = useDocumentStore((s) => s.getHistorySnapshot);
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);
  const closeDocument = useDocumentStore((s) => s.closeDocument);
  const openImageAsDocument = useDocumentStore((s) => s.openImageAsDocument);
  const addRasterLayer = useDocumentStore((s) => s.addRasterLayer);
  const addGroupLayer = useDocumentStore((s) => s.addGroupLayer);
  const duplicateActiveLayer = useDocumentStore((s) => s.duplicateActiveLayer);
  const deleteActiveLayer = useDocumentStore((s) => s.deleteActiveLayer);
  const clearGuides = useDocumentStore((s) => s.clearGuides);

  const setActiveTool = useToolStore((s) => s.setActiveTool);
  const swapColors = useToolStore((s) => s.swapColors);
  const resetDefaultColors = useToolStore((s) => s.resetDefaultColors);

  const showRulers = useUIStore((s) => s.showRulers);
  const showGuides = useUIStore((s) => s.showGuides);
  const snapToGuides = useUIStore((s) => s.snapToGuides);
  const showPixelGrid = useUIStore((s) => s.showPixelGrid);
  const rightDockOpen = useUIStore((s) => s.rightDockOpen);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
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

  const handleOpenFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await openImageAsDocument(file);
      const doc = useDocumentStore.getState().getActiveDocument();
      if (doc) fitToScreen(doc.width, doc.height);
      setStatusNotification(`Lokal geöffnet: ${file.name}`);
    } catch {
      setStatusNotification('Datei konnte nicht lokal dekodiert werden.');
    } finally {
      e.target.value = '';
    }
  };

  const handleQuickPngExport = () => {
    if (!activeDoc) return;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = activeDoc.width;
    outCanvas.height = activeDoc.height;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    if (activeDoc.backgroundColor) {
      ctx.fillStyle = activeDoc.backgroundColor;
      ctx.fillRect(0, 0, activeDoc.width, activeDoc.height);
    }
    for (const layer of activeDoc.layers) {
      if (!layer.visible || layer.type === 'group') continue;
      const surface = sharedTextureManager.getSurface(layer.id);
      if (!surface) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity * layer.fillOpacity;
      ctx.drawImage(surface.canvas, layer.transform.x, layer.transform.y);
      ctx.restore();
    }

    // Canvas toBlob strips all EXIF/IPTC/XMP metadata automatically
    outCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = activeDoc.name.replace(/\.[^.]+$/, '');
      a.download = `${baseName}_clean.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusNotification('PNG lokal ohne Metadaten exportiert.');
    }, 'image/png');
  };

  return (
    <header className="h-9 bg-[#1b1b1f] border-b border-[#34343c] px-2 flex items-center justify-between select-none shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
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
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Datei</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Neu..." shortcut="Strg+N" onSelect={() => setActiveModal('new-document')} />
                <MenuItem label="Lokal öffnen..." shortcut="Strg+O" onSelect={() => fileInputRef.current?.click()} />
                <MenuSeparator />
                <MenuItem
                  label="Schnellexport als PNG (EXIF-frei)"
                  shortcut="Strg+Shift+S"
                  disabled={!activeDoc}
                  onSelect={handleQuickPngExport}
                />
                <MenuSeparator />
                <MenuItem
                  label="Dokument schließen"
                  shortcut="Strg+W"
                  disabled={!activeDoc}
                  onSelect={() => activeDoc && closeDocument(activeDoc.id)}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Bearbeiten */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Bearbeiten</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Rückgängig" shortcut="Strg+Z" disabled={!historySnap.canUndo} onSelect={undo} />
                <MenuItem label="Wiederholen" shortcut="Strg+Shift+Z" disabled={!historySnap.canRedo} onSelect={redo} />
                <MenuSeparator />
                <MenuItem label="Vorder-/Hintergrundfarbe tauschen" shortcut="X" onSelect={swapColors} />
                <MenuItem label="Standardfarben (S/W)" shortcut="D" onSelect={resetDefaultColors} />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Bild */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Bild</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Dokument-Eigenschaften anzeigen"
                  onSelect={() => setActiveRightTab('properties')}
                />
                <MenuItem
                  label="Histogramm & Info öffnen"
                  onSelect={() => setActiveRightTab('info')}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Ebene */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Ebene</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Neue Rasterebene" shortcut="Strg+Shift+N" onSelect={() => addRasterLayer()} />
                <MenuItem label="Neue Gruppe" onSelect={() => addGroupLayer()} />
                <MenuItem label="Ebene duplizieren" shortcut="Strg+J" onSelect={duplicateActiveLayer} />
                <MenuSeparator />
                <MenuItem
                  label="Aktive Ebene löschen"
                  disabled={!activeDoc || activeDoc.layers.length <= 1}
                  onSelect={deleteActiveLayer}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Text */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Text</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Textwerkzeug aktivieren" shortcut="T" onSelect={() => setActiveTool('text')} />
                <MenuItem label="Datenschutz & Schriften-Info" onSelect={() => setActiveModal('privacy')} />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Auswahl */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Auswahl</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Auswahlrechteck" shortcut="M" onSelect={() => setActiveTool('marquee-rect')} />
                <MenuItem label="Lasso" shortcut="L" onSelect={() => setActiveTool('lasso')} />
                <MenuItem label="Zauberstab" shortcut="W" onSelect={() => setActiveTool('magic-wand')} />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Filter */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Filter</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Live-Mischmodi (27 GLSL-Shader)" onSelect={() => setActiveRightTab('layers')} />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Ansicht */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Ansicht</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Einzoomen" shortcut="Strg++" onSelect={() => zoomByFactor(1.25)} />
                <MenuItem label="Auszoomen" shortcut="Strg+-" onSelect={() => zoomByFactor(0.8)} />
                <MenuItem
                  label="An Bildschirm anpassen"
                  shortcut="Strg+0"
                  onSelect={() => activeDoc && fitToScreen(activeDoc.width, activeDoc.height)}
                />
                <MenuItem label="Tatsächliche Pixel (100%)" shortcut="Strg+1" onSelect={resetZoom100} />
                <MenuSeparator />
                <MenuItem label="Lineale" shortcut="Strg+R" checked={showRulers} onSelect={toggleRulers} />
                <MenuItem label="Hilfslinien einblenden" checked={showGuides} onSelect={toggleGuides} />
                <MenuItem label="An Hilfslinien ausrichten" checked={snapToGuides} onSelect={toggleSnapToGuides} />
                <MenuItem label="Hilfslinien löschen" onSelect={clearGuides} />
                <MenuItem label="Pixelraster" checked={showPixelGrid} onSelect={togglePixelGrid} />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Fenster */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Fenster</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem label="Ebenen" onSelect={() => setActiveRightTab('layers')} />
                <MenuItem label="Protokoll" onSelect={() => setActiveRightTab('history')} />
                <MenuItem label="Eigenschaften" onSelect={() => setActiveRightTab('properties')} />
                <MenuItem label="Farbe" onSelect={() => setActiveRightTab('color')} />
                <MenuItem label="Info & Histogramm" onSelect={() => setActiveRightTab('info')} />
                <MenuSeparator />
                <MenuItem
                  label="Rechtes Dock anzeigen"
                  checked={rightDockOpen}
                  onSelect={() => setRightDockOpen(!rightDockOpen)}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Hilfe */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={triggerClass}>Hilfe</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={contentClass} sideOffset={4} align="start">
                <MenuItem
                  label="Datenschutz & 100% Offline-Status"
                  onSelect={() => setActiveModal('privacy')}
                />
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </nav>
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
    </header>
  );
};
