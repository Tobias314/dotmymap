import { calibrate, distanceOffMap } from '../geo/calibration';
import { locationSource, POOR_ACCURACY, PROBLEM_TEXT, type Fix, type LocationProblem } from '../location';
import { keepAwake } from '../location/wakeLock';
import { getMap, getPhoto } from '../storage/db';
import { button, formatDistance, h, header, toast } from '../ui/dom';
import { askForOsm, osmAllowed, osmDeclined } from '../ui/osmConsent';
import { go, replace, up } from '../ui/router';
import type { NavView, NavViewEvents } from '../viewer/navView';
import { createPhotoNav } from '../viewer/photoNav';
import { edgeArrow } from '../viewer/viewport';
import type { Screen } from './screen';

const STALE_MS = 15000;

export const navigateScreen: Screen = async (el, scope, id) => {
  const [map, blob] = await Promise.all([getMap(id), getPhoto(id)]);
  if (!scope.active) return;
  if (!map || !blob) {
    toast('This map no longer exists.');
    return replace('/');
  }
  const result = calibrate(map.points);
  if (result.status !== 'ok') return replace(`/map/${id}/calibrate`);
  const calibration = result;

  let view: NavView | null = null;
  let fix: Fix | null = null;
  let problem: LocationProblem | null = null;
  let following = false;
  let photoOn = true;
  let osmOn = false;

  const isStale = () => !!fix && Date.now() - fix.time > STALE_MS;
  const offMap = () => (fix ? distanceOffMap(calibration, fix, map.width, map.height) : 0);

  const status = h('div', { className: 'status', role: 'status' });
  const arrow = h('div', { className: 'arrow', hidden: true });
  arrow.innerHTML = '<svg viewBox="-22 -22 44 44"><path d="M13 0L-7-9L-3 0L-7 9Z"/></svg>';
  const center = button('Center on me', () => {
    if (!view) return;
    if (!fix) return toast('Still waiting for your position.');
    if (view.photoOnly && offMap() > 0) {
      view.showAll();
      return toast('You’re off this map. The arrow points towards you.');
    }
    setFollowing(true);
    view.center(fix, true);
  }, 'fab');
  // The photo lies on OpenStreetMap, so hiding it needs OpenStreetMap to be there.
  const photoToggle = button('Photo', () => void setLayers(!photoOn, osmOn || photoOn), 'layer');
  const holder = h('div', { className: 'view' });
  el.append(
    header(map.name, () => up('/'), button('Points', () => go(`/map/${id}/calibrate`))),
    h('div', { className: 'stage' }, holder, arrow, status, h('div', { className: 'controls' }, photoToggle, center)),
  );

  const events: NavViewEvents = {
    onMove: () => setFollowing(false),
    onDot: (at, size) => {
      const a = edgeArrow(at, size, 34);
      arrow.hidden = !a;
      if (a) arrow.style.transform = `translate(${a.x - 22}px, ${a.y - 22}px) rotate(${a.angle}rad)`;
      arrow.classList.toggle('stale', isStale());
    },
  };

  /**
   * Shows the photo on OpenStreetMap, or by itself if `osm` is false: offline, or if the
   * user declined OpenStreetMap. `photo` and `osm` are never both false.
   */
  let switching = false;
  async function setLayers(photo: boolean, osm: boolean): Promise<void> {
    if (switching) return;
    switching = true;
    try {
      if (osm && !osmOn && !(await askForOsm())) return;
      if (!scope.active) return;
      if (!view || osm !== osmOn) await openView(osm);
      if (!scope.active) return;
      photoOn = photo;
      osmOn = osm;
      view?.setPhotoVisible(photo);
      if (fix) {
        view?.setFix(fix, isStale());
        if (following && !(view?.photoOnly && offMap() > 0)) view?.center(fix, true);
        else setFollowing(false);
      }
    } catch (e) {
      console.error(e);
      toast('The map could not be opened.');
    } finally {
      switching = false;
      photoToggle.setAttribute('aria-pressed', String(photoOn));
    }
  }

  async function openView(osm: boolean): Promise<void> {
    // Load everything first, so a failure leaves the current view in place.
    const osmNav = osm ? await import('../viewer/osmNav') : null;
    const photoNav = osm ? null : await createPhotoNav(blob!, calibration, events);
    if (!scope.active) return photoNav?.destroy();
    view?.destroy();
    arrow.hidden = true;
    if (photoNav) {
      view = photoNav;
      holder.replaceChildren(photoNav.el);
    } else if (osmNav) {
      const el = h('div', { className: 'osm' });
      holder.replaceChildren(el);
      let told = false;
      view = osmNav.createOsmNav(el, blob!, map!, calibration, {
        ...events,
        onTilesFailed: () => {
          if (!told) toast('OpenStreetMap can’t be loaded right now. Your photo and position still work.');
          told = true;
        },
      });
    }
  }
  scope.onLeave(() => view?.destroy());

  function setFollowing(on: boolean): void {
    following = on;
    center.classList.toggle('on', on);
  }

  let shown = '';
  function renderStatus(): void {
    const away = offMap();
    let text: string;
    let warn = true;
    if (problem && (problem !== 'unavailable' || !fix)) text = PROBLEM_TEXT[problem];
    else if (!fix) [text, warn] = ['Waiting for GPS…', false];
    else if (isStale()) text = `No GPS signal. Last position from ${Math.round((Date.now() - fix.time) / 1000)} s ago.`;
    else if (away > 0) text = `You’re off this map, ${formatDistance(away)} from its edge.`;
    else if (fix.accuracy > POOR_ACCURACY) text = `Poor GPS accuracy: ±${formatDistance(fix.accuracy)}`;
    else [text, warn] = [`±${formatDistance(fix.accuracy)}`, false];
    // Skip unchanged updates, so screen readers don't repeat them every second.
    if (text === shown) return;
    shown = text;
    status.className = warn ? 'status warn' : 'status';
    status.replaceChildren(h('span', {}, text));
    if (problem === 'denied') status.append(button('Retry', start));
  }

  let stop: (() => void) | null = null;
  function start(): void {
    stop?.();
    problem = null;
    shown = '';
    stop = locationSource.watch(
      (next) => {
        fix = next;
        problem = null;
        view?.setFix(fix, isStale());
        if (following) {
          if (view?.photoOnly && offMap() > 0) setFollowing(false);
          else view?.center(fix, false);
        }
        renderStatus();
      },
      (p) => {
        problem = p;
        renderStatus();
      },
    );
    renderStatus();
  }
  const wantOsm = navigator.onLine && !osmDeclined();
  // When we still have to ask, show the photo behind the question.
  if (!wantOsm || !osmAllowed()) await setLayers(true, false);
  if (wantOsm) await setLayers(true, true);
  if (!scope.active) return;
  // Only now, so the browser's location prompt doesn't compete with our question.
  start();

  const ticker = setInterval(() => {
    if (!fix || !isStale()) return;
    renderStatus();
    view?.setFix(fix, true);
  }, 1000);
  const release = keepAwake(() => toast('The screen may turn off: this phone doesn’t allow the app to keep it on right now.'));
  scope.onLeave(() => {
    stop?.();
    clearInterval(ticker);
    release();
  });
};
