export interface LatLon {
  lat: number;
  lon: number;
}

export interface Vec {
  x: number;
  y: number;
}

const RAD = Math.PI / 180;
const WGS84_A = 6378137;
const WGS84_E2 = 0.00669437999014;

/** Metres per degree of latitude and longitude on the WGS84 ellipsoid at a given latitude. */
function metresPerDegree(lat: number): { lat: number; lon: number } {
  const s = Math.sin(lat * RAD);
  const w = 1 - WGS84_E2 * s * s;
  const meridian = (WGS84_A * (1 - WGS84_E2)) / (w * Math.sqrt(w));
  const normal = WGS84_A / Math.sqrt(w);
  return { lat: meridian * RAD, lon: normal * Math.cos(lat * RAD) * RAD };
}

/** Local tangent-plane metres around `origin`: x points east, y points north. */
export function toLocal(origin: LatLon, p: LatLon): Vec {
  const m = metresPerDegree(origin.lat);
  // Wrap so that maps crossing the antimeridian still work.
  const dLon = ((((p.lon - origin.lon + 180) % 360) + 360) % 360) - 180;
  return { x: dLon * m.lon, y: (p.lat - origin.lat) * m.lat };
}

export function fromLocal(origin: LatLon, v: Vec): LatLon {
  const m = metresPerDegree(origin.lat);
  const lon = origin.lon + v.x / m.lon;
  return { lat: origin.lat + v.y / m.lat, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
