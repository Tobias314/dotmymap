import type { LatLon } from '../geo/local';
import { locationSource } from '../location';
import { button, h, header, toast } from '../ui/dom';
import { openOverlay } from '../ui/overlay';

const LAST_VIEW = 'dotmymap.osm';

/** Full-screen OpenStreetMap. Resolves to the tapped coordinate, or null if cancelled. */
export function pickOnOsm(title: string, start: LatLon | null): Promise<LatLon | null> {
  return openOverlay<LatLon>((el, close) => {
    let picked: LatLon | null = null;
    let stopped = false;
    const cleanups: (() => void)[] = [];
    const holder = h('div', { className: 'osm' });
    const notice = h('p', { className: 'notice', hidden: true }, 'OpenStreetMap needs a connection. Check your signal, or use “I’m standing here” instead.');
    const use = button('Use this point', () => picked && close(picked), 'primary');
    use.disabled = true;
    const locate = button('My location', () => {}, '');
    el.append(
      header(title, () => close(null)),
      notice,
      holder,
      h('div', { className: 'bottom row' }, locate, use),
    );
    notice.hidden = navigator.onLine;

    void import('./leaflet').then(({ L }) => {
      if (stopped) return;
      const map = L.map(holder, { zoomControl: false });
      cleanups.push(() => map.remove());
      map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      })
        .on('tileerror', () => (notice.hidden = false))
        .on('tileload', () => (notice.hidden = true))
        .addTo(map);

      const saved = readView();
      if (start) map.setView([start.lat, start.lon], 16);
      else if (saved) map.setView([saved.lat, saved.lon], saved.zoom);
      else map.setView([30, 0], 2);
      map.on('moveend', () => {
        const c = map.getCenter();
        localStorage.setItem(LAST_VIEW, JSON.stringify({ lat: c.lat, lon: c.lng, zoom: map.getZoom() }));
      });

      const marker = L.marker([0, 0], {
        icon: L.divIcon({ className: 'pin', iconSize: [40, 40], html: '<svg viewBox="-20 -20 40 40"><circle r="12"/><path d="M-19 0H-5M5 0H19M0-19V-5M0 5V19"/></svg>' }),
        interactive: false,
      });
      map.on('click', (e) => {
        const p = e.latlng.wrap();
        picked = { lat: p.lat, lon: p.lng };
        marker.setLatLng(e.latlng).addTo(map);
        use.disabled = false;
      });

      let stopWatch: (() => void) | null = null;
      const stop = () => {
        stopWatch?.();
        stopWatch = null;
        locate.disabled = false;
      };
      cleanups.push(stop);
      const me = L.circleMarker([0, 0], { radius: 7, color: '#fff', weight: 2, fillColor: '#1769e0', fillOpacity: 1, interactive: false });
      const findMe = (quiet: boolean) => {
        if (stopWatch) return;
        locate.disabled = true;
        stopWatch = locationSource.watch(
          (fix) => {
            stop();
            me.setLatLng([fix.lat, fix.lon]).addTo(map);
            map.setView([fix.lat, fix.lon], Math.max(16, map.getZoom()));
          },
          () => {
            // Let watch() return before stopping it; problems can be reported synchronously.
            setTimeout(stop, 0);
            if (!quiet) toast('Your location is not available. Move the map by hand instead.');
          },
        );
      };
      locate.onclick = () => findMe(false);
      if (!start && !saved) findMe(true);
    }).catch(() => {
      notice.hidden = false;
    });

    return () => {
      stopped = true;
      cleanups.forEach((c) => c());
    };
  });
}

function readView(): (LatLon & { zoom: number }) | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_VIEW) ?? 'null');
  } catch {
    return null;
  }
}
