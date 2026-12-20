import React, { useEffect, useRef, useState } from 'react';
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
import { useDocumentStore } from '../../store/documentStore';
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
    case 'fill':
      return <PaintBucket className={className} />;
    case 'gradient':
      return (
        <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.2">
          <defs>
            <linearGradient id="pf-grad-icon" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.95" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <rect x="2" y="2.5" width="12" height="11" rx="1.5" fill="url(#pf-grad-icon)" />
        </svg>
      );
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

  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const zoom = useUIStore((s) => s.viewport.zoom);
  const setViewport = useUIStore((s) => s.setViewport);
  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const setActiveRightTab = useUIStore((s) => s.setActiveRightTab);

  const [groupSelection, setGroupSelection] = useState<Record<string, ToolId>>({});
  const [hoveredGroup, setHoveredGroup] = useState<{ groupId: string; top: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const currentPct = Math.round(zoom * 100);
  const [zoomInput, setZoomInput] = useState<string>(String(currentPct));

  useEffect(() => {
    setZoomInput(String(currentPct));
  }, [currentPct]);

  const getGroupActiveTool = (group: ToolGroup): ToolId => {
    if (group.tools.some((t) => t.id === activeTool)) {
      return activeTool;
    }
    return groupSelection[group.groupId] ?? group.primary;
  };

  const selectTool = (groupId: string, toolId: ToolId) => {
    setGroupSelection((prev) => ({ ...prev, [groupId]: toolId }));
    setActiveTool(toolId);
    setHoveredGroup(null);
  };

  const openHoverGroup = (groupId: string, top: number) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setHoveredGroup({ groupId, top });
  };

  const scheduleCloseHover = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredGroup(null);
    }, 140);
  };

  const commitZoomInput = () => {
    const parsed = parseFloat(zoomInput);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(5, Math.min(3200, parsed));
      setViewport({ zoom: clamped / 100 });
      setZoomInput(String(Math.round(clamped)));
    } else {
      setZoomInput(String(currentPct));
    }
  };

  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ?? null;
  const isPixelMask = activeLayer?.type === 'pixel-mask';
  const visibleToolGroups = isPixelMask
    ? TOOL_GROUPS.filter((g) => g.primary === 'brush' || g.primary === 'shape-rect')
    : TOOL_GROUPS;

  const fgHex = rgbaToHex(foregroundColor);
  const bgHex = rgbaToHex(backgroundColor);

  return (
    <aside className="w-14 bg-[#1b1b1f] border-r border-[#34343c] py-2 flex flex-col items-center justify-between select-none shrink-0 relative z-30">
      {/* Tools */}
      <div className="flex flex-col items-center gap-0.5 w-full px-1 overflow-y-auto">
        {isPixelMask && (
          <span className="text-[9px] font-medium uppercase tracking-wider text-[#22d3ee] mb-1">
            Maske
          </span>
        )}
        {visibleToolGroups.map((group) => {
          const shownToolId = isPixelMask
            ? group.primary
            : getGroupActiveTool(group);
          const shownDef = group.tools.find((t) => t.id === shownToolId) ?? group.tools[0]!;
          const isActive = group.tools.some((t) => t.id === activeTool);
          const hasFlyout = !isPixelMask && group.tools.length > 1;
          const isHovered = !isPixelMask && hoveredGroup?.groupId === group.groupId;

          return (
            <div
              key={group.groupId}
              onMouseEnter={(e) => {
                if (isPixelMask) return;
                const rect = e.currentTarget.getBoundingClientRect();
                openHoverGroup(group.groupId, Math.min(window.innerHeight - 160, rect.top));
              }}
              onMouseLeave={scheduleCloseHover}
              onContextMenu={(e) => {
                if (isPixelMask) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                openHoverGroup(group.groupId, Math.min(window.innerHeight - 160, rect.top));
              }}
              className="relative flex items-center justify-center w-full"
            >
              <button
                type="button"
                onClick={() => selectTool(group.groupId, shownToolId)}
                aria-label={`${shownDef.label} (${shownDef.shortcut})`}
                title={`${shownDef.label} (${shownDef.shortcut})`}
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

              {/* Hover Flyout for tool options / sub-tools */}
              {isHovered && hoveredGroup && (
                <div
                  onMouseEnter={() => openHoverGroup(group.groupId, hoveredGroup.top)}
                  onMouseLeave={scheduleCloseHover}
                  className="fixed left-14 z-50 min-w-[205px] bg-[#212126] border border-[#3a3a44] rounded-md p-1 shadow-2xl"
                  style={{ top: `${hoveredGroup.top}px` }}
                >
                  {group.tools.map((sub) => {
                    const subActive = activeTool === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => selectTool(group.groupId, sub.id)}
                        className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 text-[12px] rounded-sm cursor-pointer transition-colors ${
                          subActive
                            ? 'bg-[#3b82f6] text-white'
                            : 'text-[#e4e4e7] hover:bg-[#32323a]'
                        }`}
                      >
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          {renderToolIcon(sub.id, 'w-3.5 h-3.5')}
                          {sub.label}
                        </span>
                        <span className="font-mono-tabular text-[11px] opacity-70">
                          {sub.shortcut}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom: FG/BG Swatches + Quick Mask + Dedicated Zoom Bar */}
      <div className="flex flex-col items-center gap-2 pt-2 mt-1 border-t border-[#34343c] w-full px-1 shrink-0">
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
          className={`w-8 h-5 rounded-sm border text-[10px] font-mono-tabular flex items-center justify-center transition-colors cursor-pointer ${
            quickMaskMode
              ? 'bg-[#ef4444]/25 border-[#ef4444] text-[#fca5a5]'
              : 'bg-[#27272c] border-[#34343c] text-[#a1a1aa] hover:text-white'
          }`}
        >
          Q
        </button>

        {/* Dedicated Zoom Slider + Manual % Input */}
        <div className="w-full pt-2 border-t border-[#34343c] flex flex-col items-center gap-1">
          <div className="flex items-center w-full px-0.5">
            <input
              type="number"
              aria-label="Zoom Prozent"
              min={5}
              max={3200}
              value={zoomInput}
              onChange={(e) => setZoomInput(e.target.value)}
              onBlur={commitZoomInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitZoomInput();
                  e.currentTarget.blur();
                }
              }}
              className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1 py-0.5 text-[10px] font-mono-tabular text-center text-[#ececef] outline-none focus:border-[#3b82f6]"
            />
          </div>
          <input
            type="range"
            aria-label="Zoom Schieberegler"
            min={10}
            max={500}
            step={1}
            value={Math.max(10, Math.min(500, currentPct))}
            onChange={(e) => setViewport({ zoom: Number(e.target.value) / 100 })}
            className="w-11 h-2 accent-[#3b82f6] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => activeDoc && fitToScreen(activeDoc.width, activeDoc.height)}
            title="An Bildschirm anpassen (Strg+0)"
            className="w-full py-0.5 text-[9px] text-[#a1a1aa] hover:text-white hover:bg-[#2a2a30] rounded-sm cursor-pointer"
          >
            Fit
          </button>
        </div>
      </div>
    </aside>
  );
};
