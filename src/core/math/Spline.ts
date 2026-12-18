import type { Vec2 } from './Vector2';

export interface StrokeSample {
  x: number;
  y: number;
  pressure: number;
}

/**
 * Catmull-Rom spline interpolation for smooth brush strokes and curves.
 */
export function interpolateCatmullRom(
  p0: StrokeSample,
  p1: StrokeSample,
  p2: StrokeSample,
  p3: StrokeSample,
  t: number
): StrokeSample {
  const t2 = t * t;
  const t3 = t2 * t;

  const interp = (v0: number, v1: number, v2: number, v3: number): number =>
    0.5 *
    (2 * v1 +
      (-v0 + v2) * t +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * t3);

  return {
    x: interp(p0.x, p1.x, p2.x, p3.x),
    y: interp(p0.y, p1.y, p2.y, p3.y),
    pressure: Math.max(0.05, Math.min(1, interp(p0.pressure, p1.pressure, p2.pressure, p3.pressure))),
  };
}

export function cubicBezierPoint(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;

  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}
