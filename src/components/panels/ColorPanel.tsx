import React, { useRef, useState } from 'react';
import { hexToRgba, hsbToRgba, rgbaToHex, rgbaToHsb } from '../../core/math/color';
import { useToolStore } from '../../store/toolStore';

const SWATCH_PRESETS = [
  '#FFFFFF', '#E4E4E7', '#A1A1AA', '#52525B', '#18181B', '#000000',
  '#EF4444', '#F97316', '#F59E0B', '#22C55E', '#14B8A6', '#3B82F6',
  '#6366F1', '#8B5CF6', '#EC4899', '#F43F5E', '#0EA5E9', '#84CC16',
];

export const ColorPanel: React.FC = () => {
  const foregroundColor = useToolStore((s) => s.foregroundColor);
  const backgroundColor = useToolStore((s) => s.backgroundColor);
  const setForegroundColor = useToolStore((s) => s.setForegroundColor);
  const setBackgroundColor = useToolStore((s) => s.setBackgroundColor);

  const [target, setTarget] = useState<'fg' | 'bg'>('fg');
  const activeColor = target === 'fg' ? foregroundColor : backgroundColor;
  const setActiveColor = target === 'fg' ? setForegroundColor : setBackgroundColor;

  const hsb = rgbaToHsb(activeColor);
  const hex = rgbaToHex(activeColor);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const svBoxRef = useRef<HTMLDivElement>(null);

  const hueColor = rgbaToHex(hsbToRgba({ h: hsb.h, s: 100, b: 100 }));

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const b = Math.max(0, Math.min(100, (1 - (clientY - rect.top) / rect.height) * 100));
    setActiveColor(hsbToRgba({ h: hsb.h, s: Math.round(s), b: Math.round(b) }, activeColor.a));
  };

  return (
    <div className="p-3 space-y-3 overflow-y-auto h-full">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTarget('fg')}
          className={`flex-1 py-1 px-2 text-[11px] rounded-sm border flex items-center gap-2 cursor-pointer ${
            target === 'fg'
              ? 'bg-[#2a2a30] border-[#3b82f6] text-white'
              : 'bg-[#1b1b1f] border-[#34343c] text-[#a1a1aa]'
          }`}
        >
          <span
            className="w-3.5 h-3.5 rounded-[2px] border border-white/40 shrink-0"
            style={{ backgroundColor: rgbaToHex(foregroundColor) }}
          />
          <span>Vordergrund</span>
        </button>

        <button
          type="button"
          onClick={() => setTarget('bg')}
          className={`flex-1 py-1 px-2 text-[11px] rounded-sm border flex items-center gap-2 cursor-pointer ${
            target === 'bg'
              ? 'bg-[#2a2a30] border-[#3b82f6] text-white'
              : 'bg-[#1b1b1f] border-[#34343c] text-[#a1a1aa]'
          }`}
        >
          <span
            className="w-3.5 h-3.5 rounded-[2px] border border-white/40 shrink-0"
            style={{ backgroundColor: rgbaToHex(backgroundColor) }}
          />
          <span>Hintergrund</span>
        </button>
      </div>

      {/* 2D Saturation / Brightness Picker */}
      <div
        ref={svBoxRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateSvFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateSvFromPointer(e.clientX, e.clientY);
        }}
        style={{ backgroundColor: hueColor }}
        className="relative w-full h-36 rounded-sm border border-[#3a3a44] cursor-crosshair overflow-hidden select-none"
      >
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to right, #fff, transparent)' }}
        />
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to top, #000, transparent)' }}
        />
        <div
          style={{
            left: `${hsb.s}%`,
            top: `${100 - hsb.b}%`,
          }}
          className="absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.7)] pointer-events-none"
        />
      </div>

      {/* Hue Slider + Manual Input */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
          <span>Farbton (H)</span>
          <div className="flex items-center bg-[#141416] border border-[#34343c] rounded-sm px-1">
            <input
              type="number"
              aria-label="Farbton Grad"
              min={0}
              max={359}
              value={hsb.h}
              onChange={(e) => {
                const parsed = parseFloat(e.target.value);
                if (!Number.isNaN(parsed)) {
                  const h = Math.max(0, Math.min(359, Math.round(parsed)));
                  setActiveColor(hsbToRgba({ ...hsb, h }, activeColor.a));
                }
              }}
              className="w-9 bg-transparent font-mono-tabular text-[#e4e4e7] text-right outline-none"
            />
            <span className="text-[#71717a] ml-0.5">°</span>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={359}
          value={hsb.h}
          onChange={(e) =>
            setActiveColor(hsbToRgba({ ...hsb, h: Number(e.target.value) }, activeColor.a))
          }
          style={{
            background:
              'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
          }}
          className="w-full h-2.5 rounded-sm appearance-none cursor-pointer"
        />
      </div>

      {/* Alpha Slider + Manual Input */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
          <span>Deckkraft (Alpha)</span>
          <div className="flex items-center bg-[#141416] border border-[#34343c] rounded-sm px-1">
            <input
              type="number"
              aria-label="Farbe Deckkraft Prozent"
              min={0}
              max={100}
              value={Math.round(activeColor.a * 100)}
              onChange={(e) => {
                const parsed = parseFloat(e.target.value);
                if (!Number.isNaN(parsed)) {
                  setActiveColor({
                    ...activeColor,
                    a: Math.max(0, Math.min(100, Math.round(parsed))) / 100,
                  });
                }
              }}
              className="w-9 bg-transparent font-mono-tabular text-[#e4e4e7] text-right outline-none"
            />
            <span className="text-[#71717a] ml-0.5">%</span>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(activeColor.a * 100)}
          onChange={(e) =>
            setActiveColor({ ...activeColor, a: Number(e.target.value) / 100 })
          }
          className="w-full h-2 accent-[#3b82f6] cursor-pointer"
        />
      </div>

      {/* RGB & Hex Inputs */}
      <div className="grid grid-cols-4 gap-1.5">
        {(['r', 'g', 'b'] as const).map((channel) => (
          <label key={channel} className="space-y-0.5">
            <span className="block text-[10px] text-[#a1a1aa] uppercase">{channel}</span>
            <input
              type="number"
              min={0}
              max={255}
              value={activeColor[channel]}
              onChange={(e) =>
                setActiveColor({
                  ...activeColor,
                  [channel]: Math.max(0, Math.min(255, Number(e.target.value) || 0)),
                })
              }
              className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 text-[11px] font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
            />
          </label>
        ))}

        <label className="space-y-0.5">
          <span className="block text-[10px] text-[#a1a1aa]">HEX</span>
          <input
            type="text"
            value={hexDraft ?? hex}
            onChange={(e) => setHexDraft(e.target.value)}
            onBlur={() => {
              if (hexDraft !== null) {
                setActiveColor(hexToRgba(hexDraft, activeColor.a));
                setHexDraft(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && hexDraft !== null) {
                setActiveColor(hexToRgba(hexDraft, activeColor.a));
                setHexDraft(null);
              }
            }}
            className="w-full bg-[#141416] border border-[#34343c] rounded-sm px-1.5 py-1 text-[11px] font-mono-tabular text-[#ececef] outline-none focus:border-[#3b82f6]"
          />
        </label>
      </div>

      {/* Swatches */}
      <div className="space-y-1.5 pt-1 border-t border-[#34343c]">
        <div className="text-[10px] text-[#a1a1aa]">Farbfelder</div>
        <div className="grid grid-cols-6 gap-1.5">
          {SWATCH_PRESETS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setActiveColor(hexToRgba(c, 1))}
              style={{ backgroundColor: c }}
              title={c}
              className="h-5 rounded-[2px] border border-[#3a3a44] hover:scale-105 transition-transform cursor-pointer"
            />
          ))}
        </div>
      </div>
    </div>
  );
};
