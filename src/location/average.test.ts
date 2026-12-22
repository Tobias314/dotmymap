import { expect, it } from 'vitest';
import { averageFixes } from './average';

const fix = (lat: number, lon: number, accuracy: number, time = 0) => ({ lat, lon, accuracy, time });

it('averages equal readings and does not claim better accuracy', () => {
  const r = averageFixes([fix(47, 8, 5, 1), fix(47.0002, 8.0004, 5, 2)])!;
  expect(r.lat).toBeCloseTo(47.0001, 9);
  expect(r.lon).toBeCloseTo(8.0002, 9);
  expect(r).toMatchObject({ accuracy: 5, time: 2 });
});
it('trusts accurate readings more and drops bad ones', () => {
  const r = averageFixes([fix(47, 8, 5), fix(47.001, 8, 10), fix(50, 8, 500)])!;
  expect(r.lat).toBeCloseTo(47.0002, 9);
});
it('returns null without readings', () => expect(averageFixes([])).toBeNull());
