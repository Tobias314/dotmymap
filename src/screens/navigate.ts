import { calibrate, distanceOffMap } from '../geo/calibration';
import { locationSource, POOR_ACCURACY, PROBLEM_TEXT, type Fix, type LocationProblem } from '../location';
import { keepAwake } from '../location/wakeLock';
import { getMap, getPhoto } from '../storage/db';
import { button, formatDistance, h, header, toast } from '../ui/dom';
import { askForOsm, osmDeclined } from '../ui/osmConsent';
import { go, replace, up } from '../ui/router';
import type { NavMap } from '../viewer/navMap';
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

  let view: NavMap | null = null;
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
    if (!osmOn && offMap() > 0) {
      view.showAll();
      return toast('You’re off this map. The arrow points towards you.');
    }
    setFollowing(true);
    view.center(fix, true);
  }, 'fab');
  // The photo lies on OpenStreetMap, so hiding it needs OpenStreetMap to be there.
  const photoToggle = button('Photo', () => void setLayers(!photoOn, osmOn || photoOn), 'layer');
  const compass = h('button', { type: 'button', className: 'compass', ariaLabel: 'Undo turning the map', hidden: true, onclick: () => view?.resetTurn() });
  compass.innerHTML = '<svg viewBox="-20 -20 40 40"><path class="north" d="M0-14L5.5 0H-5.5Z"/><path class="south" d="M0 14L5.5 0H-5.5Z"/></svg>';
  const holder = h('div', { className: 'view' });
  el.append(
    header(map.name, () => up('/'), button('Points', () => go(`/map/${id}/calibrate`))),
    h('div', { className: 'stage' }, holder, arrow, status, h('div', { className: 'controls' }, compass, photoToggle, center)),
  );

  let toldTilesFailed = false;
  /**
   * Shows or hides the photo, on OpenStreetMap or by itself if `osm` is false: offline, or if
   * the user declined OpenStreetMap. Once added, OpenStreetMap stays until the screen is left.
   */
  let switching = false;
  async function setLayers(photo: boolean, osm: boolean): Promise<void> {
    if (switching || !view) return;
    switching = true;
    try {
      if (osm && !osmOn) {
        if (!(await askForOsm()) || !scope.active) return;
        view.addOsm();
        osmOn = true;
        if (following) view.resetTurn();
        else view.showAll();
      }
      photoOn = photo;
      view.setPhotoVisible(photo);
    } finally {
      switching = false;
      photoToggle.setAttribute('aria-pressed', String(photoOn));
    }
  }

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
          if (!osmOn && offMap() > 0) setFollowing(false);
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
  try {
    const { createNavMap } = await import('../viewer/navMap');
    if (!scope.active) return;
    const created = await createNavMap(holder, blob, map, calibration, {
      onDrag: () => setFollowing(false),
      onDot: (at, size) => {
        const a = edgeArrow(at, size, 34);
        arrow.hidden = !a;
        if (a) arrow.style.transform = `translate(${a.x - 22}px, ${a.y - 22}px) rotate(${a.angle}rad)`;
        arrow.classList.toggle('stale', isStale());
      },
      onTurn: (bearing, turned) => {
        compass.hidden = !turned;
        compass.style.setProperty('--turn', `${-bearing}deg`);
      },
      onTilesFailed: () => {
        if (!toldTilesFailed) toast('OpenStreetMap can’t be loaded right now. Your photo and position still work.');
        toldTilesFailed = true;
      },
    });
    scope.onLeave(() => {
      view = null;
      created.destroy();
    });
    if (!scope.active) return;
    view = created;
  } catch (e) {
    console.error(e);
    if (scope.active) toast('The map could not be shown. Your browser may have graphics acceleration (WebGL) turned off.', undefined, 10000);
    return;
  }
  // If we still have to ask, the photo is already visible behind the question.
  await setLayers(true, navigator.onLine && !osmDeclined());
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
