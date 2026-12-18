export interface Vec2 {
  x: number;
  y: number;
}

export const Vector2 = {
  create(x = 0, y = 0): Vec2 {
    return { x, y };
  },

  add(a: Vec2, b: Vec2): Vec2 {
    return { x: a.x + b.x, y: a.y + b.y };
  },

  sub(a: Vec2, b: Vec2): Vec2 {
    return { x: a.x - b.x, y: a.y - b.y };
  },

  scale(v: Vec2, s: number): Vec2 {
    return { x: v.x * s, y: v.y * s };
  },

  dot(a: Vec2, b: Vec2): number {
    return a.x * b.x + a.y * b.y;
  },

  length(v: Vec2): number {
    return Math.hypot(v.x, v.y);
  },

  distance(a: Vec2, b: Vec2): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
  },

  normalize(v: Vec2): Vec2 {
    const len = Math.hypot(v.x, v.y);
    if (len < 1e-8) return { x: 0, y: 0 };
    return { x: v.x / len, y: v.y / len };
  },

  lerp(a: Vec2, b: Vec2, t: number): Vec2 {
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
  },

  perp(v: Vec2): Vec2 {
    return { x: -v.y, y: v.x };
  },
};
