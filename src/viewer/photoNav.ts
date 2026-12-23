import type { Calibration } from '../geo/calibration';
import { decode } from '../image/photo';
import type { Fix } from '../location';
import type { NavView, NavViewEvents } from './navView';
import { PhotoView } from './photoView';

/** The photo by itself, the way it was taken. Needs no connection. */
export async function createPhotoNav(photo: Blob, calibration: Calibration, events: NavViewEvents): Promise<NavView> {
  let fix: Fix | null = null;
  let stale = false;

  const view = new PhotoView(await decode(photo), {
    draw: (ctx, toScreen, size) => {
      if (!fix) return;
      const color = stale ? '#777777' : '#1769e0';
      const dot = toScreen(calibration.toPixel(fix));

      ctx.beginPath();
      for (const p of calibration.circleToPixels(fix, fix.accuracy).map(toScreen)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fillStyle = `${color}2e`;
      ctx.fill();
      ctx.strokeStyle = `${color}99`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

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
      events.onDot(dot, size);
    },
    onMove: events.onMove,
  });

  return {
    el: view.el,
    photoOnly: true,
    setFix(next, isStale) {
      fix = next;
      stale = isStale;
      view.redraw();
    },
    center: (at, zoomIn) => view.center(calibration.toPixel(at), zoomIn ? 2.5 : 1),
    showAll: () => view.showAll(),
    setPhotoVisible() {},
    destroy: () => view.destroy(),
  };
}
