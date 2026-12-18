import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { HardDrive, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  getLocalStorageReport,
  wipeAllLocalBrowserData,
  type LocalStorageReport,
} from '../../core/io/localPrivacy';
import { useUIStore } from '../../store/uiStore';

export const PrivacyModal: React.FC = () => {
  const activeModal = useUIStore((s) => s.activeModal);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const webglActive = useUIStore((s) => s.webglActive);
  const setStatusNotification = useUIStore((s) => s.setStatusNotification);

  const [report, setReport] = useState<LocalStorageReport | null>(null);
  const [wiped, setWiped] = useState(false);

  const isOpen = activeModal === 'privacy';

  useEffect(() => {
    if (isOpen) {
      setWiped(false);
      void getLocalStorageReport().then(setReport);
    }
  }, [isOpen]);

  const handleWipeAll = async () => {
    await wipeAllLocalBrowserData();
    const fresh = await getLocalStorageReport();
    setReport(fresh);
    setWiped(true);
    setStatusNotification('Alle lokalen Browser-Daten wurden restlos gelöscht.');
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && setActiveModal('none')}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/65 z-50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[500px] max-w-[95vw] bg-[#212126] border border-[#3a3a44] rounded-md shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#34343c] bg-[#1b1b1f]">
            <Dialog.Title className="flex items-center gap-2 text-[13px] font-semibold text-white">
              <ShieldCheck className="w-4 h-4 text-[#60a5fa]" />
              Datenschutz & Offline-Compliance
            </Dialog.Title>
            <Dialog.Close className="p-1 text-[#a1a1aa] hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <div className="p-4 space-y-4 text-[12px] text-[#d4d4d8]">
            <div className="p-3 bg-[#1b1b1f] border border-[#34343c] rounded-sm space-y-1.5">
              <div className="font-semibold text-white">
                100 % Clientseitige Verarbeitung (Zero-Backend)
              </div>
              <p className="text-[11px] text-[#a1a1aa] leading-relaxed">
                PixlForge lädt und verarbeitet alle Bilder, Ebenen, Pinselstriche und Schriften
                ausschließlich im Arbeitsspeicher und den lokalen Browser-Speichern Ihres Geräts.
                Es findet keinerlei Kommunikation mit Drittanbieter-Servern, CDNs oder Tracking-Diensten statt.
              </p>
            </div>

            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between py-1 border-b border-[#2e2e36]">
                <span className="text-[#a1a1aa]">Content Security Policy (CSP)</span>
                <span className="font-mono-tabular text-[#4ade80]">Aktiv (default-src &apos;none&apos;)</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#2e2e36]">
                <span className="text-[#a1a1aa]">UI- & Mono-Schriften</span>
                <span className="text-[#ececef]">Lokal gebündelt (@fontsource)</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#2e2e36]">
                <span className="text-[#a1a1aa]">Grafik-Pipeline</span>
                <span className="text-[#ececef]">
                  {webglActive ? 'WebGL2 GPU-Compositor' : 'Offscreen / Canvas2D Fallback'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#2e2e36]">
                <span className="text-[#a1a1aa]">EXIF / IPTC / XMP Metadaten</span>
                <span className="text-[#ececef]">Beim Export standardmäßig entfernt</span>
              </div>
            </div>

            <div className="p-3 bg-[#1b1b1f] border border-[#34343c] rounded-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-medium text-white text-[11px]">
                  <HardDrive className="w-3.5 h-3.5 text-[#a1a1aa]" />
                  Lokaler Browser-Speicher (IndexedDB & OPFS)
                </span>
                <span className="font-mono-tabular text-[11px] text-[#a1a1aa]">
                  {report?.estimatedUsageBytes !== null && report?.estimatedUsageBytes !== undefined
                    ? `${(report.estimatedUsageBytes / 1024).toFixed(1)} KB belegt`
                    : '0 KB belegt'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#a1a1aa]">
                  {wiped
                    ? 'Alle lokalen IndexedDB-, OPFS- und Storage-Einträge gelöscht.'
                    : `Auto-Save-Einträge: ${report?.autosaveCount ?? 0}`}
                </span>
                <button
                  type="button"
                  onClick={handleWipeAll}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium bg-[#7f1d1d]/40 hover:bg-[#991b1b]/60 border border-[#ef4444]/40 text-[#fca5a5] rounded-sm cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Alle lokalen Browser-Daten restlos löschen
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="px-4 py-1.5 text-[12px] font-medium bg-[#3b82f6] hover:bg-[#2563eb] rounded-sm text-white cursor-pointer"
              >
                Schließen
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
