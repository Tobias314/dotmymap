import type { Vec } from './local';

/**
 * Maps local metres (x east, y north) to photo pixels (x right, y down) and back.
 * Everything outside `geo/` only uses this interface, so a homography can be added
 * without touching the rest of the app.
 */
export interface PlaneTransform {
  readonly kind: 'similarity' | 'affine';
  toPixel(metres: Vec): Vec;
  toMetres(pixel: Vec): Vec;
}

/** x' = a*x + b*y + c,  y' = d*x + e*y + f */
export interface AffineMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export function applyMatrix(m: AffineMatrix, p: Vec): Vec {
  return { x: m.a * p.x + m.b * p.y + m.c, y: m.d * p.x + m.e * p.y + m.f };
}

export function determinant(m: AffineMatrix): number {
  return m.a * m.e - m.b * m.d;
}

/** Returns null if the matrix is not invertible. */
export function invertMatrix(m: AffineMatrix): AffineMatrix | null {
  const det = determinant(m);
  const size = m.a * m.a + m.b * m.b + m.d * m.d + m.e * m.e;
  if (!Number.isFinite(det) || Math.abs(det) <= 1e-12 * size) return null;
  const a = m.e / det;
  const b = -m.b / det;
  const d = -m.d / det;
  const e = m.a / det;
  return { a, b, c: -(a * m.c + b * m.f), d, e, f: -(d * m.c + e * m.f) };
}

export function transformFromMatrix(
  kind: PlaneTransform['kind'],
  matrix: AffineMatrix,
): (PlaneTransform & { matrix: AffineMatrix }) | null {
  const inverse = invertMatrix(matrix);
  if (!inverse) return null;
  return {
    kind,
    matrix,
    toPixel: (p) => applyMatrix(matrix, p),
    toMetres: (p) => applyMatrix(inverse, p),
  };
}
