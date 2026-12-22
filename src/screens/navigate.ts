import { calibrate, distanceOffMap } from '../geo/calibration';
import { decode } from '../image/photo';
import { locationSource, POOR_ACCURACY, PROBLEM_TEXT, type Fix, type LocationProblem } from '../location';
import { keepAwake } from '../location/wakeLock';
import { getMap, getPhoto } from '../storage/db';
import { button, formatDistance, h, header, toast } from '../ui/dom';
import { go, replace, up } from '../ui/router';
import { PhotoView } from '../viewer/photoView';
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
  const calibration = calibrate(map.points);
  if (calibration.status !== 'ok') return replace(`/map/${id}/calibrate`);
  const bitmap = await decode(blob);

  let fix: Fix | null = null;
  let problem: LocationProblem | null = null;
  let following = false;

  const isStale = () => !!fix && Date.now() - fix.time > STALE_MS;
  const offMap = () => (fix ? distanceOffMap(calibration, fix, map.width, map.height) : 0);

  const view = new PhotoView(bitmap, {
    draw: (ctx, toScreen, screen) => {
      if (!fix) return;
      const color = isStale() ? '#777' : '#1769e0';
      const dot = toScreen(calibration.toPixel(fix));

      ctx.beginPath();
      for (const p of calibration.circleToPixels(fix, fix.accuracy).map(toScreen)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fillStyle = `${color}2e`;
      ctx.fill();
      ctx.strokeStyle = `${color}99`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const arrow = edgeArrow(dot, screen, 34);
      if (arrow) return drawArrow(ctx, arrow, color);
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 9, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.shadowColor = '#0008';
      ctx.shadowBlur = 5;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    },
    onMove: () => setFollowing(false),
  });
  scope.onLeave(() => view.destroy());
  if (!scope.active) return;

  const status = h('div', { className: 'status', role: 'status' });
  const center = button('Center on me', () => {
    if (!fix) return toast('Still waiting for your position.');
    if (offMap() > 0) {
      view.showAll();
      return toast('You’re off this map. The arrow points towards you.');
    }
    setFollowing(true);
    view.center(calibration.toPixel(fix), 2.5);
  }, 'fab');
  el.append(
    header(map.name, () => up('/'), button('Points', () => go(`/map/${id}/calibrate`))),
    h('div', { className: 'stage' }, view.el, status, center),
  );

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
        if (following) {
          if (offMap() > 0) setFollowing(false);
          else view.center(calibration.status === 'ok' ? calibration.toPixel(fix) : { x: 0, y: 0 });
        }
        renderStatus();
        view.redraw();
      },
      (p) => {
        problem = p;
        renderStatus();
      },
    );
    renderStatus();
  }
  start();

  const ticker = setInterval(() => {
    if (!isStale()) return;
    renderStatus();
    view.redraw();
  }, 1000);
  const release = keepAwake(() => toast('The screen may turn off: this phone doesn’t allow the app to keep it on right now.'));
  scope.onLeave(() => {
    stop?.();
    clearInterval(ticker);
    release();
  });
};

function drawArrow(ctx: CanvasRenderingContext2D, at: { x: number; y: number; angle: number }, color: string): void {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.rotate(at.angle);
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-7, -9);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 9);
  ctx.closePath();
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();
}
