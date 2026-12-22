import type { Vec } from '../geo/local';

/** screen = image * scale + (x, y), in CSS pixels. */
export interface Viewport {
  scale: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const toScreen = (v: Viewport, p: Vec): Vec => ({ x: p.x * v.scale + v.x, y: p.y * v.scale + v.y });
export const toImage = (v: Viewport, p: Vec): Vec => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale });

export function centerOn(p: Vec, scale: number, screen: Size): Viewport {
  return { scale, x: screen.width / 2 - p.x * scale, y: screen.height / 2 - p.y * scale };
}

export function fitScale(image: Size, screen: Size): number {
  return Math.min(screen.width / image.width, screen.height / image.height);
}

export function fitView(image: Size, screen: Size): Viewport {
  return centerOn({ x: image.width / 2, y: image.height / 2 }, fitScale(image, screen), screen);
}

export function zoomAt(v: Viewport, at: Vec, factor: number, min: number, max: number): Viewport {
  const scale = Math.min(max, Math.max(min, v.scale * factor));
  const p = toImage(v, at);
  return { scale, x: at.x - p.x * scale, y: at.y - p.y * scale };
}

/** Keeps the middle of the screen on the photo, so it can't be lost by panning. */
export function clampView(v: Viewport, image: Size, screen: Size): Viewport {
  const c = toImage(v, { x: screen.width / 2, y: screen.height / 2 });
  const clamped = {
    x: Math.min(image.width, Math.max(0, c.x)),
    y: Math.min(image.height, Math.max(0, c.y)),
  };
  return centerOn(clamped, v.scale, screen);
}

/**
 * If `target` is off screen, where an arrow should sit (inset by `margin`) and the angle
 * it points at (radians, 0 = right, clockwise). Null if the target is visible.
 */
export function edgeArrow(target: Vec, screen: Size, margin: number): (Vec & { angle: number }) | null {
  if (target.x >= 0 && target.y >= 0 && target.x <= screen.width && target.y <= screen.height) return null;
  const cx = screen.width / 2;
  const cy = screen.height / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  const t = Math.min(
    dx === 0 ? Infinity : Math.max(0, cx - margin) / Math.abs(dx),
    dy === 0 ? Infinity : Math.max(0, cy - margin) / Math.abs(dy),
  );
  return { x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx) };
}
