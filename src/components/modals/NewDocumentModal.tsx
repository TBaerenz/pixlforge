import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { BackgroundFillPreset, DocumentColorProfile } from '../../types';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';

const PRESETS: ReadonlyArray<{ label: string; width: number; height: number; dpi: number }> = [
  { label: 'Full HD (1920 × 1080)', width: 1920, height: 1080, dpi: 72 },
  { label: 'Studio (1280 × 800)', width: 1280, height: 800, dpi: 72 },
  { label: 'Quadrat (1080 × 1080)', width: 1080, height: 1080, dpi: 72 },
  { label: '4K UHD (3840 × 2160)', width: 3840, height: 2160, dpi: 72 },
  { label: 'DIN A4 Druck (2480 × 3508)', width: 2480, height: 3508, dpi: 300 },
];

export const NewDocumentModal: React.FC = () => {
  const activeModal = useUIStore((s) => s.activeModal);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const createDocument = useDocumentStore((s) => s.createDocument);

  const [name, setName] = useState('Neues_Projekt.pxf');
  const [width, setWidth] = useState('1920');
  const [height, setHeight] = useState('1080');
  const [dpi, setDpi] = useState('72');
  const [bitDepth, setBitDepth] = useState<8 | 16>(8);
  const [colorProfile, setColorProfile] = useState<DocumentColorProfile>('sRGB');
  const [bgPreset, setBgPreset] = useState<BackgroundFillPreset>('transparent');
  const [customBg, setCustomBg] = useState('#18181b');

  const isOpen = activeModal === 'new-document';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.max(1, Math.min(8192, Math.round(Number(width) || 1920)));
    const h = Math.max(1, Math.min(8192, Math.round(Number(height) || 1080)));
    const d = Math.max(72, Math.min(1200, Math.round(Number(dpi) || 72)));
    const bgColor =
      bgPreset === 'transparent'
        ? null
        : bgPreset === 'white'
        ? '#FFFFFF'
        : bgPreset === 'black'
        ? '#000000'
        : customBg;

    createDocument({
      name: name.trim() || 'Neues_Projekt.pxf',
      width: w,
      height: h,
      dpi: d,
      bitDepth,
      colorProfile,
      backgroundColor: bgColor,
    });
    setActiveModal('none');
    setTimeout(() => fitToScreen(w, h), 30);
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && setActiveModal('none')}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/65 z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[460px] max-w-[95vw] bg-[#212126] border border-[#3a3a44] rounded-md shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#34343c] bg-[#1b1b1f]">
            <Dialog.Title className="text-[13px] font-semibold text-white">
              Neues Dokument erstellen
            </Dialog.Title>
            <Dialog.Close className="p-1 text-[#a1a1aa] hover:text-white cursor-pointer" aria-label="Schließen">
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-4 text-[12px]">
            <div className="space-y-1.5">
              <span className="block text-[11px] text-[#a1a1aa]">Vorgabe</span>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setWidth(String(p.width));
                      setHeight(String(p.height));
                      setDpi(String(p.dpi));
                    }}
                    className="px-2 py-1 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#3a3a44] rounded-sm text-[#e4e4e7] cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#a1a1aa]">Dateiname</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2.5 py-1.5 text-[#ececef] outline-none focus:border-[#3b82f6]"
              />
            </label>

            <div className="grid grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Breite (px)</span>
                <input
                  type="number"
                  min={1}
                  max={8192}
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                  onBlur={() => setWidth(String(Math.max(1, Math.min(8192, Math.round(Number(width) || 1920)))))}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1.5 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Höhe (px)</span>
                <input
                  type="number"
                  min={1}
                  max={8192}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  onBlur={() => setHeight(String(Math.max(1, Math.min(8192, Math.round(Number(height) || 1080)))))}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1.5 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Auflösung (DPI)</span>
                <input
                  type="number"
                  min={72}
                  max={1200}
                  value={dpi}
                  onChange={(e) => setDpi(e.target.value)}
                  onBlur={() => setDpi(String(Math.max(72, Math.min(1200, Math.round(Number(dpi) || 72)))))}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1.5 font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Farbtiefe</span>
                <select
                  value={bitDepth}
                  onChange={(e) => setBitDepth(Number(e.target.value) as 8 | 16)}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1.5 text-[#ececef] outline-none focus:border-[#3b82f6]"
                >
                  <option value={8}>8-Bit pro Kanal</option>
                  <option value={16}>16-Bit pro Kanal</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#a1a1aa]">Farbprofil</span>
                <select
                  value={colorProfile}
                  onChange={(e) => setColorProfile(e.target.value as DocumentColorProfile)}
                  className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1.5 text-[#ececef] outline-none focus:border-[#3b82f6]"
                >
                  <option value="sRGB">sRGB IEC61966-2.1</option>
                  <option value="Display P3">Display P3</option>
                  <option value="Adobe RGB (Sim.)">Adobe RGB (Sim.)</option>
                </select>
              </label>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-[#a1a1aa]">Hintergrundinhalt</span>
              <div className="flex items-center gap-2">
                <select
                  value={bgPreset}
                  onChange={(e) => setBgPreset(e.target.value as BackgroundFillPreset)}
                  className="flex-1 bg-[#141416] border border-[#34343c] rounded-sm px-2 py-1.5 text-[#ececef] outline-none focus:border-[#3b82f6]"
                >
                  <option value="transparent">Transparent</option>
                  <option value="white">Weiß</option>
                  <option value="black">Schwarz</option>
                  <option value="custom">Benutzerdefiniert</option>
                </select>
                {bgPreset === 'custom' && (
                  <input
                    type="color"
                    value={customBg}
                    onChange={(e) => setCustomBg(e.target.value)}
                    className="w-9 h-8 bg-transparent border border-[#34343c] rounded-sm cursor-pointer"
                  />
                )}
              </div>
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
                Erstellen
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
