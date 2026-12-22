import type { Fix } from './types';

/**
 * Combines readings taken while standing still, trusting accurate ones more.
 * Readings much worse than the best are dropped. The result keeps the best single
 * accuracy: readings share the same bias, so averaging doesn't earn a better number.
 */
export function averageFixes(fixes: Fix[]): Fix | null {
  if (!fixes.length) return null;
  const best = Math.min(...fixes.map((f) => f.accuracy));
  const used = fixes.filter((f) => f.accuracy <= Math.max(best * 2, 5));
  const ref = used[0];
  let weight = 0, lat = 0, lon = 0;
  for (const f of used) {
    const w = 1 / Math.max(f.accuracy, 1) ** 2;
    weight += w;
    lat += w * (f.lat - ref.lat);
    lon += w * (f.lon - ref.lon);
  }
  return {
    lat: ref.lat + lat / weight,
    lon: ref.lon + lon / weight,
    accuracy: best,
    time: Math.max(...used.map((f) => f.time)),
  };
}
