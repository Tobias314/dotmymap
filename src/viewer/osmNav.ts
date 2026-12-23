import type * as Leaflet from 'leaflet';
import type { Calibration } from '../geo/calibration';
import type { LatLon } from '../geo/local';
import type { Fix } from '../location';
import { h } from '../ui/dom';
import { createOsmMap, L } from './leaflet';
import type { NavView, NavViewEvents } from './navView';
import type { Size } from './viewport';

const at = (p: LatLon): Leaflet.LatLngTuple => [p.lat, p.lon];

/**
 * The photo as a Leaflet layer, placed by its calibration. Leaflet's own image overlay
 * can't rotate or shear, so this sets a CSS matrix from where three corners belong.
 * (A homography would need all four corners and `matrix3d`.)
 */
const PhotoLayer = L.Layer.extend({
  initialize(this: any, src: string, size: Size, calibration: Calibration) {
    this._size = size;
    this._corners = [
      { x: 0, y: 0 },
      { x: size.width, y: 0 },
      { x: 0, y: size.height },
    ].map((p) => L.latLng(at(calibration.toLatLon(p))));
    this._img = h('img', { src, alt: '', className: 'photo-layer leaflet-zoom-animated' });
    this._img.style.width = `${size.width}px`;
    this._img.style.height = `${size.height}px`;
  },
  onAdd(this: any) {
    this.getPane().append(this._img);
    this._reset();
  },
  onRemove(this: any) {
    this._img.remove();
  },
  getEvents(this: any) {
    return { zoom: this._reset, viewreset: this._reset, zoomanim: this._animate };
  },
  _reset(this: any) {
    this._place((c: Leaflet.LatLng) => this._map.latLngToLayerPoint(c));
  },
  _animate(this: any, e: Leaflet.ZoomAnimEvent) {
    this._place((c: Leaflet.LatLng) => this._map._latLngToNewLayerPoint(c, e.zoom, e.center));
  },
  _place(this: any, project: (c: Leaflet.LatLng) => Leaflet.Point) {
    const [o, right, down] = this._corners.map(project);
    const { width, height } = this._size;
    const m = [(right.x - o.x) / width, (right.y - o.y) / width, (down.x - o.x) / height, (down.y - o.y) / height, o.x, o.y];
    this._img.style.transform = `matrix(${m.map((v) => v.toFixed(9)).join(',')})`;
  },
}) as unknown as new (src: string, size: Size, calibration: Calibration) => Leaflet.Layer;

/** OpenStreetMap, north up, with the photo on top. `holder` must already be in the page. */
export function createOsmNav(
  holder: HTMLElement,
  photo: Blob,
  size: Size,
  calibration: Calibration,
  events: NavViewEvents & { onTilesFailed(): void },
): NavView {
  const map = createOsmMap(holder, (ok) => !ok && events.onTilesFailed());
  const url = URL.createObjectURL(photo);
  const layer = new PhotoLayer(url, size, calibration);
  const bounds = L.latLngBounds(
    [
      [0, 0],
      [size.width, 0],
      [0, size.height],
      [size.width, size.height],
    ].map(([x, y]) => at(calibration.toLatLon({ x, y }))),
  );
  map.fitBounds(bounds);
  layer.addTo(map);

  let fix: Fix | null = null;
  const circle = L.circle([0, 0], { radius: 1, weight: 1.5, interactive: false });
  const dot = L.marker([0, 0], { icon: L.divIcon({ className: 'me', iconSize: [24, 24] }), interactive: false, keyboard: false });

  const reportDot = () => {
    if (!fix) return;
    const { x: width, y: height } = map.getSize();
    events.onDot(map.latLngToContainerPoint(at(fix)), { width, height });
  };
  map.on('move zoom resize', reportDot);
  map.on('dragstart', events.onMove);
  // Following would fight with a pinch, so that stops it as well.
  holder.addEventListener('touchmove', (e) => e.touches.length > 1 && events.onMove(), { passive: true });

  return {
    el: holder,
    photoOnly: false,
    setFix(next, stale) {
      fix = next;
      const color = stale ? '#777777' : '#1769e0';
      circle.setLatLng(at(next)).setRadius(next.accuracy).setStyle({ color, opacity: 0.6, fillColor: color, fillOpacity: 0.18 }).addTo(map);
      dot.setLatLng(at(next)).addTo(map);
      dot.getElement()?.classList.toggle('stale', stale);
      reportDot();
    },
    center: (next, zoomIn) => {
      if (zoomIn) map.setView(at(next), Math.max(map.getZoom(), Math.min(17, map.getBoundsZoom(bounds) + 2)));
      else map.panTo(at(next));
    },
    showAll: () => void map.fitBounds(bounds),
    setPhotoVisible(visible) {
      if (visible) layer.addTo(map);
      else layer.remove();
    },
    destroy() {
      map.remove();
      URL.revokeObjectURL(url);
    },
  };
}
