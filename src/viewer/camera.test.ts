import { expect, it } from 'vitest';
import { bearingBetween, fitPoints, fromMercator, pixelsPerMetre, toMercator } from './camera';

it('converts to Mercator and back', () => {
  expect(toMercator({ lat: 0, lon: 0 })).toEqual({ x: 0.5, y: 0.5 });
  expect(toMercator({ lat: 85.0511287798, lon: 180 }).y).toBeCloseTo(0, 9);
  const p = fromMercator(toMercator({ lat: -33.9, lon: 151.2 }));
  expect(p.lat).toBeCloseTo(-33.9, 9);
  expect(p.lon).toBeCloseTo(151.2, 9);
});
it('knows the scale', () => {
  // 156543 m per pixel at zoom 0 with 256 px tiles, so half of that with 512 px.
  expect(1 / pixelsPerMetre(0, 0)).toBeCloseTo(78271.5, 1);
  expect(pixelsPerMetre(60, 10) / pixelsPerMetre(0, 10)).toBeCloseTo(2, 6);
});
it('measures bearings clockwise from north', () => {
  const o = { x: 0.5, y: 0.5 };
  expect(bearingBetween(o, { x: 0.5, y: 0.4 })).toBeCloseTo(0);
  expect(bearingBetween(o, { x: 0.6, y: 0.5 })).toBeCloseTo(90);
  expect(Math.abs(bearingBetween(o, { x: 0.5, y: 0.6 }))).toBeCloseTo(180);
  expect(bearingBetween(o, { x: 0.4, y: 0.5 })).toBeCloseTo(-90);
});
it('fits points, also when turned', () => {
  // Twice as wide as high, on a screen twice as high as wide: fits best when turned by 90°.
  const box = [{ x: 0.4, y: 0.45 }, { x: 0.6, y: 0.45 }, { x: 0.6, y: 0.55 }, { x: 0.4, y: 0.55 }];
  const screen = { width: 200, height: 400 };
  const north = fitPoints(box, 0, screen, 0);
  const east = fitPoints(box, 90, screen, 0);
  expect(512 * 2 ** north.zoom * 0.2).toBeCloseTo(200);
  expect(east.zoom - north.zoom).toBeCloseTo(1);
  for (const v of [north, east, fitPoints(box, 33, screen, 20)]) {
    expect(v.center.x).toBeCloseTo(0.5);
    expect(v.center.y).toBeCloseTo(0.5);
  }
});
