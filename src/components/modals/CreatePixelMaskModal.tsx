import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Grid3X3, X } from 'lucide-react';
import { useDocumentStore } from '../../store/documentStore';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';

const GRID_PRESETS: ReadonlyArray<{ label: string; w: number; h: number }> = [
  { label: '16 × 16', w: 16, h: 16 },
  { label: '32 × 32', w: 32, h: 32 },
  { label: '64 × 64', w: 64, h: 64 },
  { label: '100 × 100', w: 100, h: 100 },
  { label: '128 × 128', w: 128, h: 128 },
  { label: '256 × 256', w: 256, h: 256 },
];

export const CreatePixelMaskModal: React.FC = () => {
  const activeModal = useUIStore((s) => s.activeModal);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);
  const addPixelMaskLayer = useDocumentStore((s) => s.addPixelMaskLayer);
  const setActiveTool = useToolStore((s) => s.setActiveTool);
  const activeTool = useToolStore((s) => s.activeTool);

  const isOpen = activeModal === 'create-pixel-mask';

  const [name, setName] = useState('Pixelmaske');
  const [gridW, setGridW] = useState('100');
  const [gridH, setGridH] = useState('100');

  useEffect(() => {
    if (isOpen) {
      const w = Math.max(1, Math.min(2048, Math.round(Number(gridW) || 100)));
      const h = Math.max(1, Math.min(2048, Math.round(Number(gridH) || 100)));
      setGridW(String(w));
      setGridH(String(h));
      setName(`Pixelmaske ${w}×${h}`);
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.max(1, Math.min(2048, Math.round(Number(gridW) || 100)));
    const h = Math.max(1, Math.min(2048, Math.round(Number(gridH) || 100)));
    addPixelMaskLayer(w, h, name.trim() || `Pixelmaske ${w}×${h}`);
    if (activeTool !== 'brush' && activeTool !== 'shape-rect') {
      setActiveTool('brush');
    }
    setActiveModal('none');
    setStatusNotification(`Pixelmaske (${w} × ${h} px) eingefügt.`);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && setActiveModal('none')}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/65 z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[420px] max-w-[95vw] bg-[#212126] border border-[#3a3a44] rounded-md shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#34343c] bg-[#1b1b1f]">
            <Dialog.Title className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <Grid3X3 className="w-4 h-4 text-[#60a5fa]" />
              Neue Pixelmaske einfügen
            </Dialog.Title>
            <Dialog.Close className="p-1 text-[#a1a1aa] hover:text-white cursor-pointer" aria-label="Schließen">
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-4 text-[12px]">
            <p className="text-[11px] text-[#a1a1aa] leading-relaxed">
              Legt eine gerasterte Pixelmasken-Ebene mit fester Pixelanzahl an (z. B. 100 × 100 Pixel).
              Auf ihr stehen Pinsel und geometrische Formwerkzeuge sowie die permanente Farbpalette bereit.
            </p>

            <div className="space-y-1.5">
              <span className="block text-[11px] text-[#a1a1aa]">Vorgaben</span>
              <div className="grid grid-cols-3 gap-1.5">
                {GRID_PRESETS.map((p) => {
                  const active = Number(gridW) === p.w && Number(gridH) === p.h;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setGridW(String(p.w));
                        setGridH(String(p.h));
                        setName(`Pixelmaske ${p.w}×${p.h}`);
                      }}
                      className={`px-2 py-1.5 text-[11px] font-mono-tabular rounded-sm border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#3b82f6]/25 border-[#3b82f6] text-white'
                          : 'bg-[#2a2a30] hover:bg-[#32323a] border-[#3a3a44] text-[#e4e4e7]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#a1a1aa]">Ebenenname</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2.5 py-1.5 text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Pixel Breite</span>
                <input
                  type="number"
                  min={1}
                  max={2048}
                  value={gridW}
                  onChange={(e) => setGridW(e.target.value)}
                  onBlur={() => setGridW(String(Math.max(1, Math.min(2048, Math.round(Number(gridW) || 100)))))}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2.5 py-1.5 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Pixel Höhe</span>
                <input
                  type="number"
                  min={1}
                  max={2048}
                  value={gridH}
                  onChange={(e) => setGridH(e.target.value)}
                  onBlur={() => setGridH(String(Math.max(1, Math.min(2048, Math.round(Number(gridH) || 100)))))}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2.5 py-1.5 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
            </div>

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
                className="px-4 py-1.5 text-[12px] font-medium bg-[#3b82f6] hover:bg-[#2563eb] rounded-sm text-white cursor-pointer"
              >
                Einfügen
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
