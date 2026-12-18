import React from 'react';
import * as Slider from '@radix-ui/react-slider';
import { TOOL_BY_ID } from '../../core/tools/toolRegistry';
import { useToolStore } from '../../store/toolStore';
import { useDocumentStore } from '../../store/documentStore';
import { useUIStore } from '../../store/uiStore';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  widthClass?: string;
  onChange: (val: number) => void;
}

function CompactSlider({
  label,
  value,
  min,
  max,
  unit = '',
  widthClass = 'w-20',
  onChange,
}: SliderControlProps) {
  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="text-[11px] text-[#a1a1aa] whitespace-nowrap">{label}</span>
      <Slider.Root
        className={`relative flex items-center select-none touch-none ${widthClass} h-4 cursor-pointer`}
        value={[value]}
        min={min}
        max={max}
        step={1}
        onValueChange={(vals) => {
          const v = vals[0];
          if (v !== undefined) onChange(v);
        }}
      >
        <Slider.Track className="bg-[#34343c] relative grow rounded-full h-[3px]">
          <Slider.Range className="absolute bg-[#3b82f6] rounded-full h-full" />
        </Slider.Track>
        <Slider.Thumb className="block w-2.5 h-2.5 bg-[#e4e4e7] border border-[#141416] rounded-full hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b82f6]" />
      </Slider.Root>
      <span className="text-[11px] font-mono-tabular text-[#e4e4e7] w-10 text-right whitespace-nowrap">
        {value}{unit}
      </span>
    </div>
  );
}

export const OptionsBar: React.FC = () => {
  const activeTool = useToolStore((s) => s.activeTool);
  const brush = useToolStore((s) => s.brush);
  const updateBrush = useToolStore((s) => s.updateBrush);
  const moveAutoSelect = useToolStore((s) => s.moveAutoSelect);
  const setMoveAutoSelect = useToolStore((s) => s.setMoveAutoSelect);
  const moveShowTransformControls = useToolStore((s) => s.moveShowTransformControls);
  const setMoveShowTransformControls = useToolStore((s) => s.setMoveShowTransformControls);

  const activeDoc = useDocumentStore((s) =>
    s.documents.find((d) => d.id === s.activeDocumentId)
  );
  const zoom = useUIStore((s) => s.viewport.zoom);
  const fitToScreen = useUIStore((s) => s.fitToScreen);
  const resetZoom100 = useUIStore((s) => s.resetZoom100);
  const zoomByFactor = useUIStore((s) => s.zoomByFactor);

  const def = TOOL_BY_ID[activeTool];

  const isBrushLike =
    activeTool === 'brush' ||
    activeTool === 'eraser' ||
    activeTool === 'healing' ||
    activeTool === 'clone-stamp' ||
    activeTool === 'smudge' ||
    activeTool === 'dodge';

  return (
    <div className="h-9 bg-[#212126] border-b border-[#34343c] px-3 flex items-center justify-between gap-4 overflow-x-auto shrink-0 select-none">
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-1.5 pr-3 border-r border-[#34343c] shrink-0">
          <span className="text-[12px] font-medium text-[#ececef] whitespace-nowrap">
            {def.label}
          </span>
          <span className="text-[11px] font-mono-tabular text-[#71717a] whitespace-nowrap">
            ({def.shortcut})
          </span>
        </div>

        {isBrushLike && (
          <div className="flex items-center gap-4">
            <CompactSlider
              label="Größe"
              value={brush.size}
              min={1}
              max={250}
              unit="px"
              onChange={(size) => updateBrush({ size })}
            />
            <CompactSlider
              label="Härte"
              value={brush.hardness}
              min={0}
              max={100}
              unit="%"
              onChange={(hardness) => updateBrush({ hardness })}
            />
            <CompactSlider
              label="Deckkraft"
              value={brush.opacity}
              min={1}
              max={100}
              unit="%"
              onChange={(opacity) => updateBrush({ opacity })}
            />
            <CompactSlider
              label="Glättung"
              value={brush.smoothing}
              min={0}
              max={100}
              unit="%"
              onChange={(smoothing) => updateBrush({ smoothing })}
            />
            <button
              type="button"
              onClick={() => updateBrush({ pressureSize: !brush.pressureSize })}
              className={`px-2 py-0.5 text-[11px] rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                brush.pressureSize
                  ? 'bg-[#3b82f6]/20 border-[#3b82f6] text-[#93c5fd]'
                  : 'bg-[#2a2a30] border-[#34343c] text-[#a1a1aa] hover:text-white'
              }`}
            >
              Stiftdruck
            </button>
          </div>
        )}

        {activeTool === 'move' && (
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px] text-[#d4d4d8] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={moveAutoSelect}
                onChange={(e) => setMoveAutoSelect(e.target.checked)}
                className="accent-[#3b82f6]"
              />
              Auto-Auswahl
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-[#d4d4d8] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={moveShowTransformControls}
                onChange={(e) => setMoveShowTransformControls(e.target.checked)}
                className="accent-[#3b82f6]"
              />
              Transformationssteuerung
            </label>
          </div>
        )}

        {(activeTool === 'zoom' || activeTool === 'hand') && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => zoomByFactor(1.25)}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              + Rein
            </button>
            <button
              type="button"
              onClick={() => zoomByFactor(0.8)}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              − Raus
            </button>
            <button
              type="button"
              onClick={resetZoom100}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              100%
            </button>
            <button
              type="button"
              onClick={() => activeDoc && fitToScreen(activeDoc.width, activeDoc.height)}
              className="px-2 py-0.5 text-[11px] bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#e4e4e7] whitespace-nowrap cursor-pointer"
            >
              Anpassen
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#a1a1aa] font-mono-tabular">
        <span>{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          onClick={() => activeDoc && fitToScreen(activeDoc.width, activeDoc.height)}
          className="px-2 py-0.5 bg-[#2a2a30] hover:bg-[#32323a] border border-[#34343c] rounded-sm text-[#d4d4d8] hover:text-white font-sans cursor-pointer whitespace-nowrap"
        >
          Einpassen
        </button>
      </div>
    </div>
  );
};
