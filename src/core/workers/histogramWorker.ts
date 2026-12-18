export interface HistogramData {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  pixelCount: number;
}

self.onmessage = (event: MessageEvent<{ pixels: Uint8ClampedArray }>) => {
  const { pixels } = event.data;
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luma = new Uint32Array(256);

  // Sample stride keeps live histogram ultra-fast even on 4K canvases
  const totalPixels = pixels.length >>> 2;
  const stride = totalPixels > 250_000 ? 4 : 1;
  let sampled = 0;

  for (let i = 0; i < totalPixels; i += stride) {
    const idx = i * 4;
    const alpha = pixels[idx + 3] ?? 0;
    if (alpha === 0) continue;
    const rv = pixels[idx]!;
    const gv = pixels[idx + 1]!;
    const bv = pixels[idx + 2]!;
    r[rv]!++;
    g[gv]!++;
    b[bv]!++;
    const y = Math.min(255, Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv));
    luma[y]!++;
    sampled++;
  }

  const response: HistogramData = { r, g, b, luma, pixelCount: sampled };
  (self as unknown as Worker).postMessage(response, [r.buffer, g.buffer, b.buffer, luma.buffer]);
};
