import React, { useEffect, useRef } from 'react';
import { useUIStore } from '../../store/uiStore';

interface RulersProps {
  docWidth: number;
  docHeight: number;
  onCreateGuide?: (axis: 'x' | 'y', docPos: number) => void;
}

function chooseStep(zoom: number): number {
  const raw = 60 / zoom;
  const candidates = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  for (const c of candidates) {
    if (c >= raw) return c;
  }
  return 2000;
}

export const Rulers: React.FC<RulersProps> = ({ docWidth, docHeight, onCreateGuide }) => {
  const hRef = useRef<HTMLCanvasElement>(null);
  const vRef = useRef<HTMLCanvasElement>(null);

  const viewport = useUIStore((s) => s.viewport);
  const viewportSize = useUIStore((s) => s.viewportSize);
  const cursorSample = useUIStore((s) => s.cursorSample);

  useEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    const step = chooseStep(viewport.zoom);

    // Horizontal ruler
    const hCanvas = hRef.current;
    if (hCanvas) {
      const w = Math.max(1, viewportSize.width);
      const h = 20;
      hCanvas.width = Math.round(w * dpr);
      hCanvas.height = Math.round(h * dpr);
      const ctx = hCanvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#1b1b1f';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#34343c';
        ctx.beginPath();
        ctx.moveTo(0, h - 0.5);
        ctx.lineTo(w, h - 0.5);
        ctx.stroke();

        const docLeftScreen = w * 0.5 + viewport.panX - (docWidth * viewport.zoom) * 0.5;
        const startDoc = Math.floor(-docLeftScreen / viewport.zoom / step) * step;
        const endDoc = Math.ceil((w - docLeftScreen) / viewport.zoom / step) * step;

        ctx.fillStyle = '#8e8e98';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.strokeStyle = '#4a4a55';

        for (let d = startDoc; d <= endDoc; d += step) {
          const sx = Math.round(docLeftScreen + d * viewport.zoom) + 0.5;
          ctx.beginPath();
          ctx.moveTo(sx, 10);
          ctx.lineTo(sx, h);
          ctx.stroke();
          ctx.fillText(String(d), sx + 3, 11);

          // Minor sub-ticks
          const sub = step / 5;
          for (let k = 1; k < 5; k++) {
            const subX = Math.round(docLeftScreen + (d + sub * k) * viewport.zoom) + 0.5;
            ctx.beginPath();
            ctx.moveTo(subX, 15);
            ctx.lineTo(subX, h);
            ctx.stroke();
          }
        }

        if (cursorSample.inside) {
          const cx = docLeftScreen + cursorSample.x * viewport.zoom;
          ctx.strokeStyle = '#3b82f6';
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx, h);
          ctx.stroke();
        }
      }
    }

    // Vertical ruler
    const vCanvas = vRef.current;
    if (vCanvas) {
      const w = 20;
      const h = Math.max(1, viewportSize.height);
      vCanvas.width = Math.round(w * dpr);
      vCanvas.height = Math.round(h * dpr);
      const ctx = vCanvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#1b1b1f';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#34343c';
        ctx.beginPath();
        ctx.moveTo(w - 0.5, 0);
        ctx.lineTo(w - 0.5, h);
        ctx.stroke();

        const docTopScreen = h * 0.5 + viewport.panY - (docHeight * viewport.zoom) * 0.5;
        const startDoc = Math.floor(-docTopScreen / viewport.zoom / step) * step;
        const endDoc = Math.ceil((h - docTopScreen) / viewport.zoom / step) * step;

        ctx.fillStyle = '#8e8e98';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.strokeStyle = '#4a4a55';

        for (let d = startDoc; d <= endDoc; d += step) {
          const sy = Math.round(docTopScreen + d * viewport.zoom) + 0.5;
          ctx.beginPath();
          ctx.moveTo(10, sy);
          ctx.lineTo(w, sy);
          ctx.stroke();

          ctx.save();
          ctx.translate(10, sy + 3);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText(String(d), 0, 0);
          ctx.restore();
        }

        if (cursorSample.inside) {
          const cy = docTopScreen + cursorSample.y * viewport.zoom;
          ctx.strokeStyle = '#3b82f6';
          ctx.beginPath();
          ctx.moveTo(0, cy);
          ctx.lineTo(w, cy);
          ctx.stroke();
        }
      }
    }
  }, [viewport, viewportSize, docWidth, docHeight, cursorSample]);

  return (
    <>
      <div className="absolute top-0 left-0 w-5 h-5 bg-[#1b1b1f] border-r border-b border-[#34343c] z-20 flex items-center justify-center text-[9px] font-mono-tabular text-[#71717a]">
        px
      </div>
      <canvas
        ref={hRef}
        onDoubleClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const cssX = e.clientX - rect.left;
          const docX = (cssX - (viewportSize.width * 0.5 + viewport.panX - (docWidth * viewport.zoom) * 0.5)) / viewport.zoom;
          onCreateGuide?.('x', docX);
        }}
        title="Doppelklick: Vertikale Hilfslinie setzen"
        className="absolute top-0 left-5 right-0 h-5 z-20 cursor-ew-resize"
        style={{ width: 'calc(100% - 20px)', height: '20px' }}
      />
      <canvas
        ref={vRef}
        onDoubleClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const cssY = e.clientY - rect.top;
          const docY = (cssY - (viewportSize.height * 0.5 + viewport.panY - (docHeight * viewport.zoom) * 0.5)) / viewport.zoom;
          onCreateGuide?.('y', docY);
        }}
        title="Doppelklick: Horizontale Hilfslinie setzen"
        className="absolute top-5 left-0 bottom-0 w-5 z-20 cursor-ns-resize"
        style={{ width: '20px', height: 'calc(100% - 20px)' }}
      />
    </>
  );
};
