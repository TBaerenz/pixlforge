import React, { useState } from 'react';
import * as ContextMenu from '@radix-ui/react-context-menu';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  ArrowLeftRight,
  Bandage,
  Brush,
  CircleDashed,
  Crop,
  Eraser,
  Hand,
  Lasso,
  MousePointer2,
  PaintBucket,
  PenTool,
  Pipette,
  Search,
  Square,
  SquareDashed,
  Stamp,
  SunMedium,
  Type,
  Wand2,
  Waves,
} from 'lucide-react';
import { TOOL_GROUPS, type ToolGroup } from '../../core/tools/toolRegistry';
import { rgbaToHex } from '../../core/math/color';
import { useToolStore } from '../../store/toolStore';
import { useUIStore } from '../../store/uiStore';
import type { ToolId } from '../../types';

function renderToolIcon(toolId: ToolId, className = 'w-4 h-4') {
  switch (toolId) {
    case 'move':
      return <MousePointer2 className={className} />;
    case 'marquee-rect':
      return <SquareDashed className={className} />;
    case 'marquee-ellipse':
      return <CircleDashed className={className} />;
    case 'lasso':
      return <Lasso className={className} />;
    case 'magic-wand':
      return <Wand2 className={className} />;
    case 'crop':
      return <Crop className={className} />;
    case 'eyedropper':
      return <Pipette className={className} />;
    case 'healing':
      return <Bandage className={className} />;
    case 'clone-stamp':
      return <Stamp className={className} />;
    case 'brush':
      return <Brush className={className} />;
    case 'smudge':
      return <Waves className={className} />;
    case 'eraser':
      return <Eraser className={className} />;
    case 'gradient':
    case 'fill':
      return <PaintBucket className={className} />;
    case 'dodge':
      return <SunMedium className={className} />;
    case 'pen':
      return <PenTool className={className} />;
    case 'shape-rect':
      return <Square className={className} />;
    case 'text':
      return <Type className={className} />;
    case 'hand':
      return <Hand className={className} />;
    case 'zoom':
      return <Search className={className} />;
  }
}

export const Toolbar: React.FC = () => {
  const activeTool = useToolStore((s) => s.activeTool);
  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const backgroundColor = useToolStore((s) => s.backgroundColor);
  const quickMaskMode = useToolStore((s) => s.quickMaskMode);
  const setActiveTool = useToolStore((s) => s.setActiveTool);
  const swapColors = useToolStore((s) => s.swapColors);
  const resetDefaultColors = useToolStore((s) => s.resetDefaultColors);
  const toggleQuickMask = useToolStore((s) => s.toggleQuickMask);
  const setActiveRightTab = useUIStore((s) => s.setActiveRightTab);

  // Remembers last selected sub-tool per group
  const [groupSelection, setGroupSelection] = useState<Record<string, ToolId>>({});

  const getGroupActiveTool = (group: ToolGroup): ToolId => {
    if (group.tools.some((t) => t.id === activeTool)) {
      return activeTool;
    }
    return groupSelection[group.groupId] ?? group.primary;
  };

  const selectTool = (groupId: string, toolId: ToolId) => {
    setGroupSelection((prev) => ({ ...prev, [groupId]: toolId }));
    setActiveTool(toolId);
  };

  const fgHex = rgbaToHex(foregroundColor);
  const bgHex = rgbaToHex(backgroundColor);

  return (
    <Tooltip.Provider delayDuration={350}>
      <aside className="w-11 bg-[#1b1b1f] border-r border-[#34343c] py-2 flex flex-col items-center justify-between select-none shrink-0 overflow-y-auto">
        <div className="flex flex-col items-center gap-0.5 w-full px-1">
          {TOOL_GROUPS.map((group) => {
            const shownToolId = getGroupActiveTool(group);
            const shownDef = group.tools.find((t) => t.id === shownToolId) ?? group.tools[0]!;
            const isActive = group.tools.some((t) => t.id === activeTool);
            const hasFlyout = group.tools.length > 1;

            return (
              <ContextMenu.Root key={group.groupId}>
                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    <ContextMenu.Trigger asChild>
                      <button
                        type="button"
                        onClick={() => selectTool(group.groupId, shownToolId)}
                        aria-label={`${shownDef.label} (${shownDef.shortcut})`}
                        className={`relative w-8 h-8 rounded-sm flex items-center justify-center transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#3b82f6] text-white'
                            : 'text-[#b4b4be] hover:text-white hover:bg-[#2a2a30]'
                        }`}
                      >
                        {renderToolIcon(shownToolId, 'w-4 h-4')}
                        {hasFlyout && (
                          <span
                            className={`absolute bottom-0.5 right-0.5 w-0 h-0 border-l-[4px] border-l-transparent border-b-[4px] ${
                              isActive ? 'border-b-white/90' : 'border-b-[#71717a]'
                            }`}
                          />
                        )}
                      </button>
                    </ContextMenu.Trigger>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="right"
                      sideOffset={8}
                      className="z-50 bg-[#27272c] border border-[#3a3a44] text-[#f4f4f5] px-2.5 py-1 rounded-sm text-[11px] shadow-lg whitespace-nowrap"
                    >
                      {shownDef.label}{' '}
                      <span className="font-mono-tabular text-[#a1a1aa]">({shownDef.shortcut})</span>
                      {hasFlyout && (
                        <span className="block text-[10px] text-[#71717a]">
                          Rechtsklick für weitere Werkzeuge
                        </span>
                      )}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>

                {hasFlyout && (
                  <ContextMenu.Portal>
                    <ContextMenu.Content className="z-50 min-w-[190px] bg-[#212126] border border-[#3a3a44] rounded-md p-1 shadow-xl">
                      {group.tools.map((sub) => (
                        <ContextMenu.Item
                          key={sub.id}
                          onSelect={() => selectTool(group.groupId, sub.id)}
                          className="flex items-center justify-between gap-3 px-2.5 py-1.5 text-[12px] text-[#e4e4e7] rounded-sm outline-none cursor-pointer data-[highlighted]:bg-[#3b82f6] data-[highlighted]:text-white"
                        >
                          <span className="flex items-center gap-2">
                            {renderToolIcon(sub.id, 'w-3.5 h-3.5')}
                            {sub.label}
                          </span>
                          <span className="font-mono-tabular text-[11px] opacity-65">
                            {sub.shortcut}
                          </span>
                        </ContextMenu.Item>
                      ))}
                    </ContextMenu.Content>
                  </ContextMenu.Portal>
                )}
              </ContextMenu.Root>
            );
          })}
        </div>

        {/* Bottom Color Swatches + Swap/Reset + Quick Mask */}
        <div className="flex flex-col items-center gap-2 pt-3 mt-2 border-t border-[#34343c] w-full px-1">
          <div className="relative w-8 h-8">
            <button
              type="button"
              onClick={() => setActiveRightTab('color')}
              title={`Hintergrundfarbe: ${bgHex}`}
              style={{ backgroundColor: bgHex }}
              className="absolute bottom-0 right-0 w-5 h-5 rounded-[2px] border border-[#52525e] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setActiveRightTab('color')}
              title={`Vordergrundfarbe: ${fgHex}`}
              style={{ backgroundColor: fgHex }}
              className="absolute top-0 left-0 w-5 h-5 rounded-[2px] border border-[#e4e4e7] shadow-sm cursor-pointer"
            />
            <button
              type="button"
              onClick={swapColors}
              title="Farben tauschen (X)"
              className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 flex items-center justify-center text-[#a1a1aa] hover:text-white cursor-pointer"
            >
              <ArrowLeftRight className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={resetDefaultColors}
              title="Standardfarben S/W (D)"
              className="absolute -bottom-0.5 -left-0.5 w-3 h-3 flex items-center justify-center cursor-pointer"
            >
              <span className="w-2 h-2 bg-black border border-white/70 block" />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleQuickMask}
            title="Quick-Mask-Modus (Q)"
            className={`w-7 h-6 rounded-sm border text-[10px] font-mono-tabular flex items-center justify-center transition-colors cursor-pointer ${
              quickMaskMode
                ? 'bg-[#ef4444]/25 border-[#ef4444] text-[#fca5a5]'
                : 'bg-[#27272c] border-[#34343c] text-[#a1a1aa] hover:text-white'
            }`}
          >
            Q
          </button>
        </div>
      </aside>
    </Tooltip.Provider>
  );
};
