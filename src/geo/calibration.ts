import { extent, fitAffine, fitSimilarity, spreadRatio } from './fit';
import { distance, fromLocal, toLocal, type LatLon, type Vec } from './local';
import { determinant, transformFromMatrix, type PlaneTransform } from './transform';

/** Pairs a photo pixel (x, y) with a coordinate. */
export interface ControlPoint extends LatLon, Vec {
  id: string;
  source: 'gps' | 'map';
  /** GPS accuracy in metres; only set for GPS points. */
  accuracy?: number;
}

export type CalibrationWarning =
  /** 3+ points almost on one line: a similarity is used instead of an affine. */
  | 'collinear'
  /** 3 points that need heavy distortion to fit, so one of them may be wrong. */
  | 'distorted'
  /** The fit mirrors the map, so points are almost certainly mixed up. */
  | 'mirrored'
  /** Points are so close together that GPS error dominates. */
  | 'close-together';

export interface Calibration {
  status: 'ok';
  kind: PlaneTransform['kind'];
  /** Error per control point in metres, in input order. */
  residuals: number[];
  /** False if the fit is exact by construction, which makes the residuals meaningless. */
  residualsMeaningful: boolean;
  warnings: CalibrationWarning[];
  toPixel(p: LatLon): Vec;
  toLatLon(pixel: Vec): LatLon;
  /** Outline of a circle of `radius` metres around `p`, in pixels. */
  circleToPixels(p: LatLon, radius: number, segments?: number): Vec[];
}

export type CalibrationResult = Calibration | { status: 'too-few' } | { status: 'coincident' };

const COLLINEAR_RATIO = 0.1;
const DISTORTED_RATIO = 0.15;
const MIN_EXTENT_METRES = 1;
const MIN_EXTENT_PIXELS = 5;

export function calibrate(points: ControlPoint[]): CalibrationResult {
  if (points.length < 2) return { status: 'too-few' };

  const origin: LatLon = { lat: points[0].lat, lon: points[0].lon };
  const metres = points.map((p) => toLocal(origin, p));
  const pixels = points.map((p) => ({ x: p.x, y: p.y }));
  const size = extent(metres);
  if (size < MIN_EXTENT_METRES || extent(pixels) < MIN_EXTENT_PIXELS) return { status: 'coincident' };

  const similarityMatrix = fitSimilarity(metres, pixels);
  const similarity = similarityMatrix && transformFromMatrix('similarity', similarityMatrix);
  const warnings: CalibrationWarning[] = [];
  let transform = similarity;

  if (points.length >= 3) {
    const collinear = Math.min(spreadRatio(metres), spreadRatio(pixels)) < COLLINEAR_RATIO;
    const affineMatrix = collinear ? null : fitAffine(metres, pixels);
    const affine = affineMatrix && transformFromMatrix('affine', affineMatrix);
    if (affine) {
      transform = affine;
      // Pixel y points down, so a correctly oriented map has a negative determinant.
      if (determinant(affine.matrix) > 0) warnings.push('mirrored');
      else if (points.length === 3 && similarity) {
        const worst = Math.max(...residualsOf(similarity, metres, pixels));
        if (worst > DISTORTED_RATIO * size) warnings.push('distorted');
      }
    } else {
      warnings.push('collinear');
    }
  }
  if (!transform) return { status: 'coincident' };

  const worstAccuracy = Math.max(0, ...points.map((p) => p.accuracy ?? 0));
  if (size < 5 * worstAccuracy) warnings.push('close-together');

  const t: PlaneTransform = transform;
  return {
    status: 'ok',
    kind: t.kind,
    residuals: residualsOf(t, metres, pixels),
    residualsMeaningful: points.length > (t.kind === 'affine' ? 3 : 2),
    warnings,
    toPixel: (p) => t.toPixel(toLocal(origin, p)),
    toLatLon: (pixel) => fromLocal(origin, t.toMetres(pixel)),
    circleToPixels: (p, radius, segments = 48) => {
      const c = toLocal(origin, p);
      return Array.from({ length: segments }, (_, i) => {
        const angle = (i / segments) * 2 * Math.PI;
        return t.toPixel({ x: c.x + radius * Math.cos(angle), y: c.y + radius * Math.sin(angle) });
      });
    },
  };
}

function residualsOf(t: PlaneTransform, metres: Vec[], pixels: Vec[]): number[] {
  return metres.map((m, i) => distance(t.toMetres(pixels[i]), m));
}

/** Metres from `p` to the nearest edge of the photo; 0 if `p` is on it. */
export function distanceOffMap(c: Calibration, p: LatLon, width: number, height: number): number {
  const px = c.toPixel(p);
  const nearest = { x: Math.min(width, Math.max(0, px.x)), y: Math.min(height, Math.max(0, px.y)) };
  if (nearest.x === px.x && nearest.y === px.y) return 0;
  const v = toLocal(p, c.toLatLon(nearest));
  return Math.hypot(v.x, v.y);
}
