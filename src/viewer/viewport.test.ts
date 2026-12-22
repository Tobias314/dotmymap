import { describe, expect, it } from 'vitest';
import { centerOn, clampView, edgeArrow, fitView, toImage, toScreen, zoomAt } from './viewport';

const image = { width: 4000, height: 3000 };
const screen = { width: 400, height: 800 };

describe('viewport', () => {
  it('fits and centers the photo', () => {
    const v = fitView(image, screen);
    expect(v.scale).toBeCloseTo(0.1);
    expect(toScreen(v, { x: 2000, y: 1500 })).toEqual({ x: 200, y: 400 });
  });
  it('keeps the pinched spot in place and respects the limits', () => {
    const v = fitView(image, screen);
    const at = { x: 50, y: 420 };
    const z = zoomAt(v, at, 3, 0.05, 8);
    expect(toImage(z, at).x).toBeCloseTo(toImage(v, at).x);
    expect(toImage(z, at).y).toBeCloseTo(toImage(v, at).y);
    expect(zoomAt(v, at, 1e6, 0.05, 8).scale).toBe(8);
  });
  it('cannot lose the photo', () => {
    const v = clampView({ scale: 1, x: 99999, y: -99999 }, image, screen);
    expect(toImage(v, { x: 200, y: 400 })).toEqual({ x: 0, y: 3000 });
  });
  it('points an arrow at off-screen targets only', () => {
    expect(edgeArrow({ x: 10, y: 10 }, screen, 30)).toBeNull();
    const right = edgeArrow({ x: 5000, y: 400 }, screen, 30)!;
    expect(right).toMatchObject({ x: 370, y: 400, angle: 0 });
    const down = edgeArrow({ x: 200, y: 9000 }, screen, 30)!;
    expect(down.y).toBe(770);
    expect(down.angle).toBeCloseTo(Math.PI / 2);
  });
  it('centers on a point', () => {
    expect(toScreen(centerOn({ x: 7, y: 9 }, 2, screen), { x: 7, y: 9 })).toEqual({ x: 200, y: 400 });
  });
});
