import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Activity,
  ChevronRight,
  History,
  Layers,
  Palette,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { useUIStore, type RightPanelTab } from '../../store/uiStore';
import { LayersPanel } from './LayersPanel';
import { HistoryPanel } from './HistoryPanel';
import { ColorPanel } from './ColorPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { InfoHistogramPanel } from './InfoHistogramPanel';

const TAB_ITEMS: ReadonlyArray<{
  id: RightPanelTab;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'layers', label: 'Ebenen', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'history', label: 'Protokoll', icon: <History className="w-3.5 h-3.5" /> },
  { id: 'properties', label: 'Eigenschaften', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
  { id: 'color', label: 'Farbe', icon: <Palette className="w-3.5 h-3.5" /> },
  { id: 'info', label: 'Info', icon: <Activity className="w-3.5 h-3.5" /> },
];

export const RightDock: React.FC = () => {
  const rightDockOpen = useUIStore((s) => s.rightDockOpen);
  const rightDockWidth = useUIStore((s) => s.rightDockWidth);
  const activeRightTab = useUIStore((s) => s.activeRightTab);
  const setRightDockOpen = useUIStore((s) => s.setRightDockOpen);
  const setRightDockWidth = useUIStore((s) => s.setRightDockWidth);
  const setActiveRightTab = useUIStore((s) => s.setActiveRightTab);
  const setActiveModal = useUIStore((s) => s.setActiveModal);

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startWidth = rightDockWidth;

    const onMove = (ev: PointerEvent) => {
      const delta = startX - ev.clientX;
      setRightDockWidth(startWidth + delta);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!rightDockOpen) {
    return (
      <aside className="w-9 bg-[#1b1b1f] border-l border-[#34343c] py-2 flex flex-col items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setActiveModal('add-layer')}
          title="Neue Ebene einfügen"
          aria-label="Neue Ebene einfügen"
          className="w-7 h-7 rounded-sm flex items-center justify-center bg-[#3b82f6] hover:bg-[#2563eb] text-white cursor-pointer mb-1"
        >
          <Plus className="w-4 h-4" />
        </button>
        {TAB_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveRightTab(item.id)}
            title={item.label}
            className="w-7 h-7 rounded-sm flex items-center justify-center text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] cursor-pointer"
          >
            {item.icon}
          </button>
        ))}
      </aside>
    );
  }

  return (
    <aside
      style={{ width: `${rightDockWidth}px` }}
      className="relative bg-[#1b1b1f] border-l border-[#34343c] flex flex-col shrink-0 select-none"
    >
      {/* Left resize handle */}
      <div
        onPointerDown={startResize}
        title="Dockbreite anpassen"
        className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-[#3b82f6]/60 z-20"
      />

      <Tabs.Root
        value={activeRightTab}
        onValueChange={(v) => setActiveRightTab(v as RightPanelTab)}
        className="flex flex-col h-full min-h-0"
      >
        <div className="flex items-center justify-between bg-[#1b1b1f] border-b border-[#34343c] px-1 pt-1 shrink-0">
          <Tabs.List className="flex items-center gap-0.5 overflow-x-auto">
            {TAB_ITEMS.map((item) => (
              <Tabs.Trigger
                key={item.id}
                value={item.id}
                title={item.label}
                className="flex items-center gap-1 px-2 py-1.5 text-[11px] rounded-t-sm text-[#a1a1aa] hover:text-white data-[state=active]:bg-[#212126] data-[state=active]:text-white data-[state=active]:border-t data-[state=active]:border-x data-[state=active]:border-[#34343c] whitespace-nowrap cursor-pointer outline-none"
              >
                {item.icon}
                <span className="hidden sm:inline">{item.label}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveModal('add-layer')}
              title="Neue Ebene einfügen"
              aria-label="Neue Ebene einfügen"
              className="p-1 rounded-sm bg-[#3b82f6] hover:bg-[#2563eb] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRightDockOpen(false)}
              title="Panel einklappen"
              className="p-1 text-[#71717a] hover:text-white cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-[#212126]">
          <Tabs.Content value="layers" className="h-full">
            <LayersPanel />
          </Tabs.Content>
          <Tabs.Content value="history" className="h-full">
            <HistoryPanel />
          </Tabs.Content>
          <Tabs.Content value="properties" className="h-full">
            <PropertiesPanel />
          </Tabs.Content>
          <Tabs.Content value="color" className="h-full">
            <ColorPanel />
          </Tabs.Content>
          <Tabs.Content value="info" className="h-full">
            <InfoHistogramPanel />
          </Tabs.Content>
        </div>
      </Tabs.Root>
    </aside>
  );
};
