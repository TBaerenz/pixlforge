import React, { useEffect, useRef } from 'react';
import { useUIStore } from '../../store/uiStore';

export const InfoHistogramPanel: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorSample = useUIStore((s) => s.cursorSample);
  const histogram = useUIStore((s) => s.histogram);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = '#27272c';
    ctx.lineWidth = 1;
    for (let x = 1; x < 4; x++) {
      const gx = Math.round((w / 4) * x) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }

    if (!histogram || histogram.pixelCount === 0) return;

    let maxVal = 1;
    for (let i = 1; i < 255; i++) {
      const peak = Math.max(
        histogram.r[i] ?? 0,
        histogram.g[i] ?? 0,
        histogram.b[i] ?? 0,
        histogram.luma[i] ?? 0
      );
      if (peak > maxVal) maxVal = peak;
    }

    const drawChannel = (bins: number[], stroke: string, fill: string) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * w;
        const norm = Math.min(1, (bins[i] ?? 0) / maxVal);
        const y = h - norm * (h - 6);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawChannel(histogram.r, 'rgba(239,68,68,0.85)', 'rgba(239,68,68,0.22)');
    drawChannel(histogram.g, 'rgba(34,197,94,0.85)', 'rgba(34,197,94,0.22)');
    drawChannel(histogram.b, 'rgba(59,130,246,0.85)', 'rgba(59,130,246,0.22)');
    ctx.restore();
  }, [histogram]);

  const rgba = cursorSample.rgba;

  return (
    <div className="p-3 space-y-4 overflow-y-auto h-full text-[11px]">
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-[#ececef]">RGB-Histogramm</h3>
          <span className="font-mono-tabular text-[10px] text-[#71717a]">Web Worker</span>
        </div>
        <canvas
          ref={canvasRef}
          width={260}
          height={110}
          className="w-full h-[110px] rounded-sm border border-[#34343c] block"
        />
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-[#ececef] pb-1 border-b border-[#34343c]">
          Cursor-Info
        </h3>
        <div className="grid grid-cols-2 gap-y-1.5 font-mono-tabular text-[#d4d4d8]">
          <span className="text-[#a1a1aa] font-sans">Position</span>
          <span className="text-right">
            {cursorSample.inside ? `${cursorSample.x}, ${cursorSample.y} px` : '—'}
          </span>
          <span className="text-[#a1a1aa] font-sans">Rot (R)</span>
          <span className="text-right">{rgba ? rgba[0] : '—'}</span>
          <span className="text-[#a1a1aa] font-sans">Grün (G)</span>
          <span className="text-right">{rgba ? rgba[1] : '—'}</span>
          <span className="text-[#a1a1aa] font-sans">Blau (B)</span>
          <span className="text-right">{rgba ? rgba[2] : '—'}</span>
          <span className="text-[#a1a1aa] font-sans">Alpha (A)</span>
          <span className="text-right">{rgba ? `${Math.round((rgba[3] / 255) * 100)}%` : '—'}</span>
        </div>
      </section>
    </div>
  );
};
