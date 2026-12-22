import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  FolderPlus,
  Grid3X3,
  ImagePlus,
  Layers,
  Paintbrush,
  PenTool,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';

type LayerChoice =
  | 'raster'
  | 'vector'
  | 'pixel-mask'
  | 'import-pixel-mask'
  | 'import-image'
  | 'group';

const LAYER_OPTIONS: ReadonlyArray<{
  id: LayerChoice;
  label: string;
  description: string;
  defaultName: string;
  accent: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'raster',
    label: 'Malebene (Raster)',
    description: 'Frei malen, radieren, Kalligrafie & Texturstempel',
    defaultName: 'Neue Malebene',
    accent: 'text-[#e4e4e7]',
    icon: <Paintbrush className="w-4 h-4" />,
  },
  {
    id: 'vector',
    label: 'Vektorebene',
    description: 'Formen, Polygon, Text & verlustfrei skalierbar',
    defaultName: 'Neue Vektorebene',
    accent: 'text-[#60a5fa]',
    icon: <PenTool className="w-4 h-4" />,
  },
  {
    id: 'pixel-mask',
    label: 'Pixelmaske',
    description: 'Quadratisches Raster mit fester Pixelanzahl',
    defaultName: 'Pixelmaske',
    accent: 'text-[#22d3ee]',
    icon: <Grid3X3 className="w-4 h-4" />,
  },
  {
    id: 'import-pixel-mask',
    label: 'Pixelmaske importieren',
    description: 'Pixel- oder Bilddatei in eine Maske laden',
    defaultName: '',
    accent: 'text-[#22d3ee]',
    icon: <Upload className="w-4 h-4" />,
  },
  {
    id: 'import-image',
    label: 'Bild / Datei importieren',
    description: 'Grafik oder Foto lokal öffnen & einfügen',
    defaultName: '',
    accent: 'text-[#a78bfa]',
    icon: <ImagePlus className="w-4 h-4" />,
  },
  {
    id: 'group',
    label: 'Gruppe (Ordner)',
    description: 'Mehrere Ebenen übersichtlich bündeln',
    defaultName: 'Neue Gruppe',
    accent: 'text-[#fbbf24]',
    icon: <FolderPlus className="w-4 h-4" />,
  },
];

export const AddLayerModal: React.FC = () => {
  const activeModal = useUIStore((s) => s.activeModal);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const openImportPixelMaskModal = useUIStore((s) => s.openImportPixelMaskModal);
  const setActiveRightTab = useUIStore((s) => s.setActiveRightTab);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);

  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const addRasterLayer = useDocumentStore((s) => s.addRasterLayer);
  const addVectorLayer = useDocumentStore((s) => s.addVectorLayer);
  const addGroupLayer = useDocumentStore((s) => s.addGroupLayer);

  const isOpen = activeModal === 'add-layer';

  const [selected, setSelected] = useState<LayerChoice>('raster');
  const [layerName, setLayerName] = useState('Neue Malebene');

  useEffect(() => {
    if (isOpen) {
      setSelected('raster');
      setLayerName('Neue Malebene');
    }
  }, [isOpen]);

  const supportsCustomName =
    selected === 'raster' || selected === 'vector' || selected === 'group';

  const commitChoice = (choice: LayerChoice) => {
    if (choice === 'pixel-mask') {
      setActiveModal('create-pixel-mask');
      return;
    }
    if (choice === 'import-pixel-mask') {
      const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId);
      openImportPixelMaskModal(activeLayer?.type === 'pixel-mask' ? activeLayer.id : null);
      return;
    }
    if (choice === 'import-image') {
      setActiveModal('none');
      window.dispatchEvent(new CustomEvent('pixlforge:open-file'));
      return;
    }

    const trimmed = layerName.trim();
    if (choice === 'raster') {
      addRasterLayer(trimmed || undefined);
      setStatusNotification('Neue Malebene eingefügt.');
    } else if (choice === 'vector') {
      addVectorLayer(trimmed || undefined);
      setStatusNotification('Neue Vektorebene eingefügt.');
    } else if (choice === 'group') {
      addGroupLayer(trimmed || undefined);
      setStatusNotification('Neue Gruppe eingefügt.');
    }
    setActiveRightTab('layers');
    setActiveModal('none');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    commitChoice(selected);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && setActiveModal('none')}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/65 z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[480px] max-w-[95vw] bg-[#212126] border border-[#3a3a44] rounded-md shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#34343c] bg-[#1b1b1f]">
            <Dialog.Title className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Layers className="w-4 h-4 text-[#60a5fa]" />
              Neue Ebene einfügen
            </Dialog.Title>
            <Dialog.Close
              className="p-1 text-[#a1a1aa] hover:text-white cursor-pointer"
              aria-label="Schließen"
            >
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-4 text-[12px]">
            <div className="grid grid-cols-2 gap-2">
              {LAYER_OPTIONS.map((opt) => {
                const active = selected === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelected(opt.id);
                      if (opt.defaultName) setLayerName(opt.defaultName);
                    }}
                    onDoubleClick={() => commitChoice(opt.id)}
                    className={`text-left p-2.5 rounded-sm border transition-colors cursor-pointer flex items-start gap-2.5 ${
                      active
                        ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-white'
                        : 'bg-[#1b1b1f] border-[#34343c] text-[#d4d4d8] hover:border-[#4b4b57] hover:bg-[#27272c]'
                    }`}
                  >
                    <span className={`mt-0.5 shrink-0 ${active ? 'text-white' : opt.accent}`}>
                      {opt.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[12px] font-medium leading-tight">
                        {opt.label}
                      </span>
                      <span className="block text-[10px] text-[#a1a1aa] mt-0.5 leading-snug">
                        {opt.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {supportsCustomName && (
              <label className="block space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Ebenenname (optional)</span>
                <input
                  type="text"
                  value={layerName}
                  onChange={(e) => setLayerName(e.target.value)}
                  placeholder="Name der neuen Ebene..."
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2.5 py-1.5 text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#34343c]">
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="px-3 py-1.5 text-[12px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#3a3a44] rounded-sm text-[#e4e4e7] cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-1.5 text-[12px] font-medium bg-[#3b82f6] hover:bg-[#2563eb] rounded-sm text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {selected === 'pixel-mask' || selected === 'import-pixel-mask' || selected === 'import-image'
                  ? 'Weiter...'
                  : 'Ebene einfügen'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
