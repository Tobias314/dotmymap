import { calibrate, type CalibrationResult, type CalibrationWarning, type ControlPoint } from '../geo/calibration';
import type { LatLon, Vec } from '../geo/local';
import { decode } from '../image/photo';
import { locationSource, POOR_ACCURACY, PROBLEM_TEXT, type Fix, type LocationProblem } from '../location';
import { averageFixes } from '../location/average';
import { getMap, getPhoto, saveMap } from '../storage/db';
import { button, formatDistance, h, header, toast } from '../ui/dom';
import { replace, up } from '../ui/router';
import { PhotoView } from '../viewer/photoView';
import { pickOnOsm } from './osmPicker';
import type { Screen } from './screen';

const READINGS = 5;
const TOUCH_RADIUS = 24;

const WARNING_TEXT: Record<CalibrationWarning, string> = {
  collinear: 'Your points are almost on one line. Add one well off to the side for a reliable result.',
  distorted: 'These 3 points don’t agree well. One may be wrong, or the photo was taken at a steep angle. A 4th point will help.',
  mirrored: 'The map comes out mirrored, so some points are probably mixed up. Check each one.',
  'close-together': 'Your points are close together compared to the GPS accuracy. Add one further away.',
};

/** What the bottom panel shows. A draft is a point being added (no id) or edited. */
type Draft = { id?: string; pixel: Vec };
type Mode = { name: 'list' } | { name: 'draft' | 'gps'; draft: Draft };

export const calibrateScreen: Screen = async (el, scope, id) => {
  const [map, blob] = await Promise.all([getMap(id), getPhoto(id)]);
  if (!scope.active) return;
  if (!map || !blob) {
    toast('This map no longer exists.');
    return replace('/');
  }
  const bitmap = await decode(blob);

  let mode: Mode = { name: 'list' };
  let result: CalibrationResult = calibrate(map.points);
  let stopGps: (() => void) | null = null;

  const view = new PhotoView(bitmap, {
    draw: (ctx, toScreen) => {
      const draft = mode.name === 'list' ? null : mode.draft;
      map.points.forEach((p, i) => {
        if (p.id !== draft?.id) drawMarker(ctx, toScreen(p), String(i + 1), false);
      });
      if (draft) drawMarker(ctx, toScreen(draft.pixel), draft.id ? String(indexOf(draft.id) + 1) : '+', true);
    },
    onTap: (pixel, screen) => {
      if (mode.name === 'gps') return;
      if (mode.name === 'draft') return setMode({ name: 'draft', draft: { ...mode.draft, pixel } });
      const hit = map.points.find((p) => {
        const s = view.project(p);
        return Math.hypot(s.x - screen.x, s.y - screen.y) < TOUCH_RADIUS;
      });
      setMode({ name: 'draft', draft: hit ? { id: hit.id, pixel: { x: hit.x, y: hit.y } } : { pixel } });
    },
  });
  scope.onLeave(() => {
    stopGps?.();
    view.destroy();
  });
  if (!scope.active) return;

  const done = button('Done', () => up(`/map/${id}`), 'primary');
  const panel = h('section', { className: 'panel' });
  el.append(header(map.name, () => up('/'), done), view.el, panel);

  const indexOf = (pointId: string) => map.points.findIndex((p) => p.id === pointId);

  function setMode(next: Mode): void {
    if (next.name !== 'gps') {
      stopGps?.();
      stopGps = null;
    }
    const changedScreen = next.name !== mode.name;
    mode = next;
    renderPanel();
    if (changedScreen) panel.scrollTop = 0;
    view.redraw();
  }

  async function setPoints(points: ControlPoint[]): Promise<void> {
    map!.points = points;
    result = calibrate(points);
    setMode({ name: 'list' });
    try {
      await saveMap(map!);
    } catch (e) {
      console.error(e);
      toast('The points could not be saved. The phone may be out of storage.');
    }
  }

  function savePoint(draft: Draft, where: LatLon, source: ControlPoint['source'], accuracy?: number): void {
    const point: ControlPoint = { id: draft.id ?? crypto.randomUUID(), ...draft.pixel, lat: where.lat, lon: where.lon, source, accuracy };
    void setPoints(draft.id ? map!.points.map((p) => (p.id === draft.id ? point : p)) : [...map!.points, point]);
  }

  function removePoint(pointId: string): void {
    const before = map!.points;
    void setPoints(before.filter((p) => p.id !== pointId));
    toast('Point deleted', { label: 'Undo', run: () => scope.active && void setPoints(before) });
  }

  function startGps(draft: Draft): void {
    stopGps?.();
    const gpsMode: Mode = { name: 'gps', draft };
    setMode(gpsMode);
    const ui = gpsPanel(draft);
    panel.replaceChildren(...ui.elements);
    let fixes: Fix[] = [];
    stopGps = locationSource.watch(
      (fix) => {
        if (mode !== gpsMode) return;
        // Keep collecting past the target, but only average the latest readings.
        fixes = [...fixes, fix].slice(-READINGS);
        ui.update(fixes, null);
      },
      (problem) => {
        if (mode === gpsMode) ui.update(fixes, problem);
      },
    );
  }

  async function pickOnMap(draft: Draft): Promise<void> {
    const existing = map!.points.find((p) => p.id === draft.id);
    const start =
      existing ?? (result.status === 'ok' ? result.toLatLon(draft.pixel) : map!.points[map!.points.length - 1]) ?? null;
    const picked = await pickOnOsm('Tap the same point', start);
    if (picked && scope.active) savePoint(draft, picked, 'map');
  }

  function renderPanel(): void {
    done.disabled = result.status !== 'ok';
    if (mode.name === 'list') panel.replaceChildren(...listPanel());
    else if (mode.name === 'draft') panel.replaceChildren(...draftPanel(mode.draft));
    // The GPS panel is managed by startGps.
  }

  function listPanel(): HTMLElement[] {
    const n = map!.points.length;
    const parts: HTMLElement[] = [h('p', { className: 'lead' }, 'Tap a spot on the photo that you can identify.')];
    if (n === 0) parts.push(h('p', {}, 'Good spots: where you’re standing, a junction, a summit or a building. You need at least 2, far apart.'));
    else if (n === 1) parts.push(h('p', { className: 'info' }, 'One more point needed. A single point says where the map is, but not its scale or direction. Choose one far from the first.'));
    else if (result.status === 'coincident')
      parts.push(h('p', { className: 'warn' }, 'These points are in the same place. Add one further away, or fix the wrong one.'));
    else if (result.status === 'ok') {
      parts.push(...result.warnings.map((w) => h('p', { className: 'warn' }, WARNING_TEXT[w])));
      if (!result.residualsMeaningful)
        parts.push(h('p', { className: 'info' }, `Ready to use. ${n === 2 ? 'A 3rd point corrects for a tilted photo, and a 4th lets' : 'A 4th point lets'} the app check how accurate the points are.`));
    }
    const worst = result.status === 'ok' && result.residualsMeaningful ? Math.max(...result.residuals) : null;
    parts.push(
      ...map!.points.map((p, i) => {
        const error = worst !== null && result.status === 'ok' ? result.residuals[i] : null;
        return h(
          'div',
          { className: 'point' },
          h(
            'button',
            { type: 'button', className: 'open', onclick: () => edit(p) },
            h('b', {}, String(i + 1)),
            h(
              'span',
              {},
              p.source === 'gps' ? `GPS ±${formatDistance(p.accuracy ?? 0)}` : 'Picked on map',
              error !== null && h('small', { className: error === worst && n > 3 ? 'worst' : '' }, `Error ${formatDistance(error)}${error === worst && n > 4 ? ' (largest)' : ''}`),
            ),
          ),
          button('Delete', () => removePoint(p.id), 'danger-text'),
        );
      }),
    );
    return parts;
  }

  function edit(p: ControlPoint): void {
    view.center(p);
    setMode({ name: 'draft', draft: { id: p.id, pixel: { x: p.x, y: p.y } } });
  }

  function draftPanel(draft: Draft): HTMLElement[] {
    const existing = map!.points.find((p) => p.id === draft.id);
    const moved = existing && (existing.x !== draft.pixel.x || existing.y !== draft.pixel.y);
    const parts: HTMLElement[] = [
      h('p', { className: 'lead' }, existing ? `Point ${indexOf(existing.id) + 1}` : 'Where is this spot in the real world?'),
      h('p', {}, existing ? 'Tap the photo to move it, or set its real-world position again.' : 'Tap the photo again to adjust the marker. Zoom in to be precise.'),
    ];
    if (existing && moved)
      parts.push(button('Save new position on photo', () => savePoint(draft, existing, existing.source, existing.accuracy), 'primary big'));
    parts.push(
      h(
        'div',
        { className: 'row' },
        button('I’m standing here', () => startGps(draft), moved ? '' : 'primary'),
        button('Pick on map', () => void pickOnMap(draft), moved ? '' : 'primary'),
      ),
      h(
        'div',
        { className: 'row' },
        button('Cancel', () => setMode({ name: 'list' })),
        existing ? button('Delete point', () => removePoint(existing.id), 'danger-text') : null,
      ),
    );
    return parts;
  }

  /** Built once and then updated in place: replacing a button mid-press would lose the tap. */
  function gpsPanel(draft: Draft): { elements: HTMLElement[]; update(fixes: Fix[], problem: LocationProblem | null): void } {
    let average: Fix | null = null;
    const info = h('div', { className: 'gps-info' });
    const save = button('Save point', () => average && savePoint(draft, average, 'gps', average.accuracy), 'primary');
    const retry = button('Retry', () => startGps(draft));
    const update = (fixes: Fix[], problem: LocationProblem | null) => {
      average = averageFixes(fixes);
      save.disabled = !average;
      save.textContent = average && fixes.length < READINGS ? 'Save now' : 'Save point';
      retry.hidden = !problem;
      info.replaceChildren();
      if (problem) info.append(h('p', { className: 'warn' }, PROBLEM_TEXT[problem]));
      else if (!average) info.append(h('p', { className: 'busy' }, 'Waiting for GPS…'));
      if (!average) return;
      info.append(
        h('p', {}, h('strong', { className: 'accuracy' }, `±${formatDistance(average.accuracy)}`), ` · ${fixes.length} of ${READINGS} readings averaged`),
      );
      if (average.accuracy > POOR_ACCURACY)
        info.append(h('p', { className: 'warn' }, 'Poor accuracy. Wait a moment in the open, or pick this point on the map instead.'));
    };
    update([], null);
    return {
      elements: [
        h('p', { className: 'lead' }, 'Stand still at the marked spot'),
        info,
        h('div', { className: 'row' }, button('Cancel', () => setMode({ name: 'draft', draft })), retry, save),
      ],
      update,
    };
  }

  renderPanel();
};

function drawMarker(ctx: CanvasRenderingContext2D, p: Vec, label: string, active: boolean): void {
  // A crosshair marks the exact spot; the label sits beside it so it stays visible.
  const color = active ? '#e0341b' : '#1b1b1b';
  for (const [stroke, width] of [['#fff', 5], [color, 2]] as const) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(p.x + dx * 4, p.y + dy * 4);
      ctx.lineTo(p.x + dx * 15, p.y + dy * 15);
    }
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(p.x + 18, p.y - 18, 11, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, p.x + 18, p.y - 17.5);
}
