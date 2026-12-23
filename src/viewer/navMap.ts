import { ImageSource, Map as MapLibre, Marker, setWorkerUrl, type LngLatLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Calibration } from '../geo/calibration';
import type { LatLon, Vec } from '../geo/local';
import { decode, render } from '../image/photo';
import type { Fix } from '../location';
import { h } from '../ui/dom';
import { bearingBetween, fitPoints, fromMercator, pixelsPerMetre, toMercator, WORLD_SIZE } from './camera';
import type { Size } from './viewport';

setWorkerUrl(new URL(workerUrl, import.meta.url).href);

const lngLat = (p: LatLon): LngLatLike => [p.lon, p.lat];
const LEVELS = 4;

export interface NavMapEvents {
  /** The user dragged the map away. */
  onDrag(): void;
  /** Where the position currently is on screen, which may be outside of `size`. */
  onDot(at: Vec, size: Size): void;
  /** `bearing` is the compass direction the top of the screen faces, in degrees. */
  onTurn(bearing: number, turnedByUser: boolean): void;
  onTilesFailed(): void;
}

export interface NavMap {
  setFix(fix: Fix, stale: boolean): void;
  /** Centers on a position, optionally zooming in if the view is far out. */
  center(fix: Fix, zoomIn: boolean): void;
  showAll(): void;
  /** Undoes the user's turning: north up on OpenStreetMap, upright for the photo by itself. */
  resetTurn(): void;
  setPhotoVisible(visible: boolean): void;
  /** Puts OpenStreetMap under the photo. Ask for permission first, see `askForOsm`. */
  addOsm(): void;
  destroy(): void;
}

/**
 * The calibrated photo on a map that can be moved, zoomed and turned with two fingers.
 * It starts without OpenStreetMap, which works offline. `holder` must be in the page.
 */
export async function createNavMap(
  holder: HTMLElement,
  photo: Blob,
  size: Size,
  calibration: Calibration,
  events: NavMapEvents,
): Promise<NavMap> {
  const { width, height } = size;
  // Clockwise from the top left, as MapLibre expects.
  const corners = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }].map((p) => calibration.toLatLon(p));
  const outline = corners.map(toMercator);
  const middle = (y: number) => toMercator(calibration.toLatLon({ x: width / 2, y }));
  let homeBearing = bearingBetween(middle(height), middle(0));

  const fit = () => {
    const v = fitPoints(outline, homeBearing, { width: holder.clientWidth, height: holder.clientHeight }, 12);
    return { center: lngLat(fromMercator(v.center)), zoom: v.zoom, bearing: homeBearing };
  };

  const bitmap = await decode(photo);
  const map = new MapLibre({
    container: holder,
    style: { version: 8, sources: {}, layers: [] },
    ...fit(),
    maxZoom: 22,
    maxPitch: 0,
    touchPitch: false,
    pitchWithRotate: false,
    attributionControl: { compact: false },
  });
  map.on('error', (e) => {
    if ((e as { sourceId?: string }).sourceId === 'osm') events.onTilesFailed();
    else console.error(e.error);
  });
  await new Promise<void>((resolve) => map.once('load', () => resolve()));

  // MapLibre doesn't smooth images that are shown much smaller than they are, which makes map
  // labels flicker. So use smaller copies when zoomed out, each up to its actual size.
  const photoWidth = Math.hypot(outline[1].x - outline[0].x, outline[1].y - outline[0].y);
  const actualSize = Math.log2(width / (photoWidth * WORLD_SIZE * devicePixelRatio));
  const layerIds: string[] = [];
  const clampZoom = (z: number) => Math.min(24, Math.max(0, z));
  for (let level = LEVELS - 1; level >= 0; level--) {
    const name = `photo-${level}`;
    const image = level ? render(bitmap, 0, Math.max(width, height) / 2 ** level) : bitmap;
    const coordinates = corners.map((c) => [c.lon, c.lat]) as [[number, number], [number, number], [number, number], [number, number]];
    map.addSource(name, { type: 'image', coordinates });
    map.getSource<ImageSource>(name)!.updateImage({ image, coordinates });
    map.addLayer({
      id: name,
      type: 'raster',
      source: name,
      minzoom: level === LEVELS - 1 ? 0 : clampZoom(actualSize - level - 1),
      maxzoom: level === 0 ? 24 : clampZoom(actualSize - level),
      paint: { 'raster-fade-duration': 0 },
    });
    layerIds.push(name);
  }

  let fix: Fix | null = null;
  const halo = h('div', { className: 'halo' });
  const dot = h('div', { className: 'position' }, halo, h('div', { className: 'me' }));
  const marker = new Marker({ element: dot });

  const update = () => {
    const bearing = map.getBearing();
    const off = Math.abs(((bearing - homeBearing + 540) % 360) - 180);
    events.onTurn(bearing, off > 0.5);
    if (!fix) return;
    // The map is never tilted, so the accuracy is a plain circle.
    const diameter = `${2 * fix.accuracy * pixelsPerMetre(fix.lat, map.getZoom())}px`;
    halo.style.width = halo.style.height = diameter;
    events.onDot(map.project(lngLat(fix)), { width: holder.clientWidth, height: holder.clientHeight });
  };
  map.on('move', update);
  map.on('resize', update);
  update();

  // Zooming and turning with two fingers keeps following the position; only dragging stops it.
  let fingers = 0;
  const countFingers = (e: TouchEvent) => (fingers = e.touches.length);
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const)
    holder.addEventListener(type, countFingers, { passive: true, capture: true });
  map.on('dragstart', () => fingers < 2 && events.onDrag());

  return {
    setFix(next, stale) {
      fix = next;
      dot.classList.toggle('stale', stale);
      marker.setLngLat(lngLat(next)).addTo(map);
      update();
    },
    center(next, zoomIn) {
      // This would cut off a gesture or a turn in progress. The next fix catches up.
      if (!zoomIn && (fingers > 0 || map.isRotating() || map.isZooming())) return;
      const zoom = zoomIn ? Math.max(map.getZoom(), Math.min(17, fit().zoom + 1.5)) : map.getZoom();
      map.easeTo({ center: lngLat(next), zoom, duration: 400 });
    },
    showAll: () => void map.easeTo({ ...fit(), duration: 400 }),
    resetTurn: () => void map.easeTo({ bearing: homeBearing, duration: 300 }),
    setPhotoVisible(visible) {
      for (const id of layerIds) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    },
    addOsm() {
      if (map.getSource('osm')) return;
      map.addSource('osm', {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      });
      map.addLayer({ id: 'osm', type: 'raster', source: 'osm' }, layerIds[0]);
      homeBearing = 0;
      update();
    },
    destroy() {
      map.remove();
      bitmap.close();
    },
  };
}
