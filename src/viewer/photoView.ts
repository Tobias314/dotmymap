import type { Vec } from '../geo/local';
import { h } from '../ui/dom';
import { centerOn, clampView, fitScale, fitView, toImage, toScreen, zoomAt, type Size, type Viewport } from './viewport';

const TAP_SLOP = 8;

export interface PhotoViewOptions {
  /** Draws on top of the photo, in CSS pixels. */
  draw(ctx: CanvasRenderingContext2D, toScreen: (p: Vec) => Vec, screen: Size): void;
  onTap?(image: Vec, screen: Vec): void;
  /** The user panned or zoomed. */
  onMove?(): void;
}

/** A photo on a canvas with pan, pinch and wheel zoom. */
export class PhotoView {
  readonly el = h('canvas', { className: 'photo' });
  private readonly ctx = this.el.getContext('2d')!;
  private view: Viewport = { scale: 1, x: 0, y: 0 };
  private screen: Size = { width: 0, height: 0 };
  private touched = false;
  private frame = 0;
  private readonly pointers = new Map<number, Vec>();
  private tapStart: Vec | null = null;
  private readonly observer = new ResizeObserver(() => this.resize());

  constructor(private readonly bitmap: ImageBitmap, private readonly options: PhotoViewOptions) {
    this.observer.observe(this.el);
    this.el.addEventListener('pointerdown', this.down);
    this.el.addEventListener('pointermove', this.move);
    this.el.addEventListener('pointerup', this.up);
    this.el.addEventListener('pointercancel', this.up);
    this.el.addEventListener('wheel', this.wheel, { passive: false });
  }

  destroy(): void {
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
    this.bitmap.close();
  }

  redraw(): void {
    if (!this.frame) this.frame = requestAnimationFrame(this.paint);
  }

  /** Where a photo pixel currently is on the canvas, in CSS pixels. */
  project(p: Vec): Vec {
    return toScreen(this.view, p);
  }

  showAll(): void {
    this.touched = false;
    this.setView(fitView(this.bitmap, this.screen));
  }

  /** Centers on a photo pixel, zooming in to at least `minZoom` times the fitted size. */
  center(p: Vec, minZoom = 1): void {
    this.touched = true;
    const scale = Math.max(this.view.scale, Math.min(this.maxScale, fitScale(this.bitmap, this.screen) * minZoom));
    this.setView(centerOn(p, scale, this.screen));
  }

  private get maxScale(): number {
    return Math.max(8, fitScale(this.bitmap, this.screen) * 8);
  }

  private setView(v: Viewport): void {
    this.view = clampView(v, this.bitmap, this.screen);
    this.redraw();
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.el;
    if (!width || !height) return;
    const middle = toImage(this.view, { x: this.screen.width / 2, y: this.screen.height / 2 });
    this.screen = { width, height };
    this.el.width = Math.round(width * devicePixelRatio);
    this.el.height = Math.round(height * devicePixelRatio);
    this.setView(this.touched ? centerOn(middle, this.view.scale, this.screen) : fitView(this.bitmap, this.screen));
    // Resizing clears the canvas, so paint now instead of flashing blank for a frame.
    this.paint();
  }

  private readonly paint = (): void => {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    const { ctx, view, bitmap } = this;
    if (!this.screen.width) return;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, this.screen.width, this.screen.height);
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(bitmap, view.x, view.y, bitmap.width * view.scale, bitmap.height * view.scale);
    this.options.draw(ctx, (p) => toScreen(view, p), this.screen);
  };

  private local(e: MouseEvent): Vec {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private readonly down = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, this.local(e));
    // A second finger makes this a pinch, never a tap.
    this.tapStart = this.pointers.size === 1 ? this.local(e) : null;
  };

  private readonly move = (e: PointerEvent): void => {
    if (!this.pointers.has(e.pointerId)) return;
    const now = this.local(e);
    if (this.tapStart) {
      if (Math.hypot(now.x - this.tapStart.x, now.y - this.tapStart.y) < TAP_SLOP) return;
      this.tapStart = null;
      // Start panning from here, so the photo doesn't jump by the slop distance.
      this.pointers.set(e.pointerId, now);
      return;
    }
    const before = gesture([...this.pointers.values()]);
    this.pointers.set(e.pointerId, now);
    const after = gesture([...this.pointers.values()]);
    const panned = {
      ...this.view,
      x: this.view.x + after.middle.x - before.middle.x,
      y: this.view.y + after.middle.y - before.middle.y,
    };
    this.zoom(panned, after.middle, before.spread > 0 ? after.spread / before.spread : 1);
  };

  private readonly up = (e: PointerEvent): void => {
    if (!this.pointers.delete(e.pointerId)) return;
    const start = this.tapStart;
    this.tapStart = null;
    if (start && e.type === 'pointerup') {
      const p = toImage(this.view, start);
      if (p.x >= 0 && p.y >= 0 && p.x <= this.bitmap.width && p.y <= this.bitmap.height) this.options.onTap?.(p, start);
    }
  };

  private readonly wheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoom(this.view, this.local(e), Math.exp(-e.deltaY * 0.002));
  };

  private zoom(from: Viewport, at: Vec, factor: number): void {
    this.touched = true;
    const min = fitScale(this.bitmap, this.screen) * 0.8;
    this.setView(zoomAt(from, at, factor, min, this.maxScale));
    this.options.onMove?.();
  }
}

function gesture(points: Vec[]): { middle: Vec; spread: number } {
  const [a, b] = points;
  if (!b) return { middle: a, spread: 0 };
  return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.hypot(a.x - b.x, a.y - b.y) };
}
