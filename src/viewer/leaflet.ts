// Loaded on demand: only "Pick on map" uses Leaflet. Navigation needs rotation, see navMap.ts.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export { L };

/** Creates a map with OpenStreetMap tiles. Ask for permission first, see `askForOsm`. */
export function createOsmMap(holder: HTMLElement, onTiles: (ok: boolean) => void): L.Map {
  const map = L.map(holder, { zoomControl: false });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  })
    .on('tileerror', () => onTiles(false))
    .on('tileload', () => onTiles(true))
    .addTo(map);
  return map;
}
