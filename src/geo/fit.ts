import type { Vec } from './local';
import type { AffineMatrix } from './transform';

export function centroid(points: Vec[]): Vec {
  const sum = points.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

/**
 * Least-squares similarity (scale, rotation, translation) from metres to pixels.
 * Metres have y up and pixels have y down, so the fit runs against (px, -py), where it
 * is a pure rotation and scale, and the flip is folded back into the matrix.
 * Exact for 2 points. Returns null if all points share one location.
 */
export function fitSimilarity(metres: Vec[], pixels: Vec[]): AffineMatrix | null {
  if (metres.length < 2 || metres.length !== pixels.length) return null;
  const cm = centroid(metres);
  const cp = centroid(pixels);
  let re = 0;
  let im = 0;
  let norm = 0;
  metres.forEach((m, i) => {
    const ux = m.x - cm.x;
    const uy = m.y - cm.y;
    const vx = pixels[i].x - cp.x;
    const vy = -(pixels[i].y - cp.y);
    re += ux * vx + uy * vy;
    im += ux * vy - uy * vx;
    norm += ux * ux + uy * uy;
  });
  if (norm === 0) return null;
  re /= norm;
  im /= norm;
  return withTranslation(re, -im, -im, -re, cm, cp);
}

/**
 * Least-squares affine from metres to pixels. Exact for 3 points.
 * Returns null if the points are collinear.
 */
export function fitAffine(metres: Vec[], pixels: Vec[]): AffineMatrix | null {
  if (metres.length < 3 || metres.length !== pixels.length) return null;
  const cm = centroid(metres);
  const cp = centroid(pixels);
  let xx = 0, xy = 0, yy = 0;
  let px = 0, py = 0, qx = 0, qy = 0;
  metres.forEach((m, i) => {
    const ux = m.x - cm.x;
    const uy = m.y - cm.y;
    const vx = pixels[i].x - cp.x;
    const vy = pixels[i].y - cp.y;
    xx += ux * ux;
    xy += ux * uy;
    yy += uy * uy;
    px += vx * ux;
    py += vx * uy;
    qx += vy * ux;
    qy += vy * uy;
  });
  const det = xx * yy - xy * xy;
  if (det <= 1e-12 * (xx + yy) ** 2) return null;
  return withTranslation(
    (px * yy - py * xy) / det,
    (py * xx - px * xy) / det,
    (qx * yy - qy * xy) / det,
    (qy * xx - qx * xy) / det,
    cm,
    cp,
  );
}

function withTranslation(a: number, b: number, d: number, e: number, from: Vec, to: Vec): AffineMatrix {
  return { a, b, c: to.x - a * from.x - b * from.y, d, e, f: to.y - d * from.x - e * from.y };
}

/**
 * How two-dimensional a set of points is: the ratio of its minor to major spread.
 * 0 means all on one line, 1 means equally spread in every direction.
 */
export function spreadRatio(points: Vec[]): number {
  const c = centroid(points);
  let xx = 0, xy = 0, yy = 0;
  for (const p of points) {
    xx += (p.x - c.x) ** 2;
    xy += (p.x - c.x) * (p.y - c.y);
    yy += (p.y - c.y) ** 2;
  }
  const mean = (xx + yy) / 2;
  const diff = Math.hypot((xx - yy) / 2, xy);
  if (mean + diff === 0) return 0;
  return Math.sqrt(Math.max(0, mean - diff) / (mean + diff));
}

/** Largest distance between any two points. */
export function extent(points: Vec[]): number {
  let max = 0;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      max = Math.max(max, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y));
  return max;
}
