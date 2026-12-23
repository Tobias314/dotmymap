import type { LatLon, Vec } from '../geo/local';
import type { Size } from './viewport';

const RAD = Math.PI / 180;
/** Width of the whole world in CSS pixels at zoom 0, as MapLibre defines it. */
export const WORLD_SIZE = 512;

/** Web Mercator, scaled so the world spans 0..1. y points south. */
export function toMercator(p: LatLon): Vec {
  return {
    x: (p.lon + 180) / 360,
    y: (1 - Math.asinh(Math.tan(p.lat * RAD)) / Math.PI) / 2,
  };
}

export function fromMercator(v: Vec): LatLon {
  return { lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * v.y))) / RAD, lon: v.x * 360 - 180 };
}

/** CSS pixels per metre. */
export function pixelsPerMetre(lat: number, zoom: number): number {
  return (WORLD_SIZE * 2 ** zoom) / (2 * Math.PI * 6378137 * Math.cos(lat * RAD));
}

/** Compass direction (degrees, clockwise from north) from one Mercator point to another. */
export function bearingBetween(from: Vec, to: Vec): number {
  return Math.atan2(to.x - from.x, from.y - to.y) / RAD;
}

/** The view that just fits all `points` on a screen whose top faces `bearing`. */
export function fitPoints(points: Vec[], bearing: number, screen: Size, padding: number): { center: Vec; zoom: number } {
  const cos = Math.cos(bearing * RAD);
  const sin = Math.sin(bearing * RAD);
  // Facing east turns the map counter-clockwise, and so on.
  const turned = points.map((p) => ({ x: p.x * cos + p.y * sin, y: -p.x * sin + p.y * cos }));
  const xs = turned.map((p) => p.x);
  const ys = turned.map((p) => p.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const mid = { x: (left + right) / 2, y: (top + bottom) / 2 };
  const scale = Math.min(
    Math.max(1, screen.width - 2 * padding) / (right - left),
    Math.max(1, screen.height - 2 * padding) / (bottom - top),
  );
  return {
    center: { x: mid.x * cos - mid.y * sin, y: mid.x * sin + mid.y * cos },
    zoom: Math.log2(scale / WORLD_SIZE),
  };
}
