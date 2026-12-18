import type { Vec2 } from './Vector2';

/**
 * 2D Affine transformation matrix stored in column-major 3x3 layout:
 * [ a, b, 0,
 *   c, d, 0,
 *   tx, ty, 1 ]
 */
export class Matrix2D {
  public readonly m: Float32Array;

  constructor(values?: ArrayLike<number>) {
    this.m = new Float32Array(9);
    if (values && values.length >= 9) {
      for (let i = 0; i < 9; i++) {
        this.m[i] = values[i] ?? 0;
      }
    } else {
      this.m[0] = 1;
      this.m[4] = 1;
      this.m[8] = 1;
    }
  }

  static identity(): Matrix2D {
    return new Matrix2D();
  }

  static translation(tx: number, ty: number): Matrix2D {
    return new Matrix2D([1, 0, 0, 0, 1, 0, tx, ty, 1]);
  }

  static scaling(sx: number, sy: number): Matrix2D {
    return new Matrix2D([sx, 0, 0, 0, sy, 0, 0, 0, 1]);
  }

  static rotation(rad: number): Matrix2D {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return new Matrix2D([c, s, 0, -s, c, 0, 0, 0, 1]);
  }

  multiply(other: Matrix2D): Matrix2D {
    const a = this.m;
    const b = other.m;
    const a0 = a[0]!, a1 = a[1]!, a3 = a[3]!, a4 = a[4]!, a6 = a[6]!, a7 = a[7]!;
    const b0 = b[0]!, b1 = b[1]!, b3 = b[3]!, b4 = b[4]!, b6 = b[6]!, b7 = b[7]!;

    return new Matrix2D([
      a0 * b0 + a3 * b1,
      a1 * b0 + a4 * b1,
      0,
      a0 * b3 + a3 * b4,
      a1 * b3 + a4 * b4,
      0,
      a0 * b6 + a3 * b7 + a6,
      a1 * b6 + a4 * b7 + a7,
      1,
    ]);
  }

  transformPoint(p: Vec2): Vec2 {
    const m = this.m;
    return {
      x: m[0]! * p.x + m[3]! * p.y + m[6]!,
      y: m[1]! * p.x + m[4]! * p.y + m[7]!,
    };
  }

  invert(): Matrix2D | null {
    const m = this.m;
    const a = m[0]!, b = m[1]!, c = m[3]!, d = m[4]!, tx = m[6]!, ty = m[7]!;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-8) return null;
    const invDet = 1 / det;
    return new Matrix2D([
      d * invDet,
      -b * invDet,
      0,
      -c * invDet,
      a * invDet,
      0,
      (c * ty - d * tx) * invDet,
      (b * tx - a * ty) * invDet,
      1,
    ]);
  }
}
