import { describe, expect, it } from 'vitest';
import { calibrate, distanceOffMap, type Calibration, type ControlPoint } from './calibration';
import { fitAffine, fitSimilarity, spreadRatio } from './fit';
import { fromLocal, toLocal, type LatLon, type Vec } from './local';
import { applyMatrix, invertMatrix, type AffineMatrix } from './transform';

const ORIGIN: LatLon = { lat: 47.874, lon: 8.004 };

/** Independent reference: map rotated clockwise by `deg`, `scale` px/m, origin at `at`. */
function photo(deg: number, scale: number, at: Vec): (m: Vec) => Vec {
  const t = (deg * Math.PI) / 180;
  return (m) => {
    // Clockwise on screen, starting from north-up: east → right, north → up (negative y).
    const x = m.x * scale;
    const y = -m.y * scale;
    return { x: at.x + x * Math.cos(t) - y * Math.sin(t), y: at.y + x * Math.sin(t) + y * Math.cos(t) };
  };
}

function point(m: Vec, px: Vec, extra: Partial<ControlPoint> = {}): ControlPoint {
  return { id: `${m.x},${m.y}`, source: 'map', ...fromLocal(ORIGIN, m), ...px, ...extra };
}

function ok(points: ControlPoint[]): Calibration {
  const c = calibrate(points);
  if (c.status !== 'ok') throw new Error(c.status);
  return c;
}

function expectVec(actual: Vec, expected: Vec, digits = 3) {
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.y).toBeCloseTo(expected.y, digits);
}

describe('local metres', () => {
  it('matches known WGS84 degree lengths', () => {
    expect(toLocal({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }).x).toBeCloseTo(111319.49, 1);
    expect(toLocal({ lat: 45, lon: 0 }, { lat: 46, lon: 0 }).y).toBeCloseTo(111131.8, 0);
    expect(toLocal({ lat: 60, lon: 0 }, { lat: 60, lon: 1 }).x).toBeCloseTo(55800, -1);
  });
  it('has x east and y north', () => {
    const v = toLocal(ORIGIN, { lat: ORIGIN.lat + 0.01, lon: ORIGIN.lon - 0.01 });
    expect(v.x).toBeLessThan(0);
    expect(v.y).toBeGreaterThan(0);
  });
  it('round-trips, including in the southern hemisphere', () => {
    for (const o of [ORIGIN, { lat: -33.9, lon: -70.1 }]) {
      const v = { x: 1234.5, y: -987.6 };
      expectVec(toLocal(o, fromLocal(o, v)), v, 6);
    }
  });
  it('works across the antimeridian', () => {
    const o = { lat: -17, lon: 179.999 };
    const v = toLocal(o, { lat: -17, lon: -179.999 });
    expect(v.x).toBeGreaterThan(200);
    expect(v.x).toBeLessThan(220);
    expect(fromLocal(o, v).lon).toBeCloseTo(-179.999, 9);
  });
});

describe('similarity', () => {
  it('flips the y axis on a north-up map', () => {
    const m = fitSimilarity([{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 500, y: 500 }, { x: 700, y: 500 }])!;
    expectVec(applyMatrix(m, { x: 0, y: 100 }), { x: 500, y: 300 }); // north is up
    expectVec(applyMatrix(m, { x: 0, y: -100 }), { x: 500, y: 700 });
  });
  it('puts north on the right when the map is turned 90° clockwise', () => {
    const f = photo(90, 2, { x: 500, y: 500 });
    const src = [{ x: 0, y: 0 }, { x: 100, y: 50 }];
    const m = fitSimilarity(src, src.map(f))!;
    expectVec(applyMatrix(m, { x: 0, y: 100 }), { x: 700, y: 500 });
  });
  it.each([0, 37, 90, 180, 213, 270, -15])('recovers a map rotated by %i° from 2 points', (deg) => {
    const f = photo(deg, 1.7, { x: 820, y: 1310 });
    const src = [{ x: 0, y: 0 }, { x: 310, y: -120 }];
    const m = fitSimilarity(src, src.map(f))!;
    for (const p of [{ x: 55, y: 400 }, { x: -300, y: -20 }]) expectVec(applyMatrix(m, p), f(p));
  });
  it('returns null for identical points', () => {
    expect(fitSimilarity([{ x: 1, y: 1 }, { x: 1, y: 1 }], [{ x: 0, y: 0 }, { x: 9, y: 9 }])).toBeNull();
  });
});

describe('affine', () => {
  const truth: AffineMatrix = { a: 1.8, b: 0.4, c: 900, d: 0.3, e: -1.5, f: 1200 };
  const src = [{ x: 0, y: 0 }, { x: 300, y: 40 }, { x: 80, y: 260 }];

  it('recovers a sheared, flipped map exactly from 3 points', () => {
    const m = fitAffine(src, src.map((p) => applyMatrix(truth, p)))!;
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f'] as const) expect(m[key]).toBeCloseTo(truth[key], 6);
  });
  it.each([30, 135, 250])('recovers a map rotated by %i°', (deg) => {
    const f = photo(deg, 0.8, { x: 100, y: 200 });
    const m = fitAffine(src, src.map(f))!;
    expectVec(applyMatrix(m, { x: -70, y: 500 }), f({ x: -70, y: 500 }));
  });
  it('is a least-squares optimum for noisy points', () => {
    const pts = [...src, { x: 350, y: 300 }, { x: -100, y: 150 }];
    const noise = [[3, -2], [-4, 1], [2, 5], [-1, -3], [4, 2]];
    const dst = pts.map((p, i) => {
      const v = applyMatrix(truth, p);
      return { x: v.x + noise[i][0], y: v.y + noise[i][1] };
    });
    const cost = (m: AffineMatrix) =>
      pts.reduce((s, p, i) => {
        const v = applyMatrix(m, p);
        return s + (v.x - dst[i].x) ** 2 + (v.y - dst[i].y) ** 2;
      }, 0);
    const best = fitAffine(pts, dst)!;
    for (const [key, step] of [['a', 0.002], ['b', 0.002], ['c', 0.5], ['d', 0.002], ['e', 0.002], ['f', 0.5]] as const)
      for (const sign of [1, -1]) expect(cost({ ...best, [key]: best[key] + sign * step })).toBeGreaterThan(cost(best));
  });
  it('returns null for collinear points', () => {
    const line = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 30, y: 30 }];
    expect(fitAffine(line, src)).toBeNull();
  });
  it('inverts', () => {
    const p = { x: 12, y: -34 };
    expectVec(applyMatrix(invertMatrix(truth)!, applyMatrix(truth, p)), p, 6);
    expect(invertMatrix({ a: 1, b: 2, c: 0, d: 2, e: 4, f: 0 })).toBeNull();
  });
});

describe('spreadRatio', () => {
  it('is 0 on a line and 1 for a square', () => {
    expect(spreadRatio([{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 9 }])).toBeCloseTo(0, 6);
    expect(spreadRatio([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }])).toBeCloseTo(1, 6);
  });
});

describe('calibrate', () => {
  const f = photo(25, 1.5, { x: 1000, y: 1500 });
  const corners = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 0, y: 400 }, { x: 400, y: 400 }];

  it('needs two distinct points', () => {
    expect(calibrate([]).status).toBe('too-few');
    expect(calibrate([point(corners[0], f(corners[0]))]).status).toBe('too-few');
    const p = point(corners[0], f(corners[0]));
    expect(calibrate([p, { ...p, x: p.x + 300 }]).status).toBe('coincident');
    expect(calibrate([p, { ...p, lat: p.lat + 0.01 }]).status).toBe('coincident');
  });
  it('uses a similarity for 2 points and an affine from 3', () => {
    const pts = corners.map((m) => point(m, f(m)));
    const two = ok(pts.slice(0, 2));
    const three = ok(pts.slice(0, 3));
    expect([two.kind, two.residualsMeaningful]).toEqual(['similarity', false]);
    expect([three.kind, three.residualsMeaningful]).toEqual(['affine', false]);
    expect(ok(pts).residualsMeaningful).toBe(true);
    for (const c of [two, three]) {
      const target = { x: 220, y: 130 };
      expectVec(c.toPixel(fromLocal(ORIGIN, target)), f(target));
      const back = toLocal(ORIGIN, c.toLatLon(f(target)));
      expectVec(back, target);
      expect(c.warnings).toEqual([]);
    }
  });
  it('gives a bad point the largest residual, in metres', () => {
    const pts = [...corners, { x: 200, y: 200 }, { x: 200, y: 0 }].map((m) => point(m, f(m)));
    pts[4] = { ...pts[4], x: pts[4].x + 60 }; // 60 px = 40 m
    const { residuals } = ok(pts);
    expect(residuals.indexOf(Math.max(...residuals))).toBe(4);
    expect(residuals[4]).toBeGreaterThan(20);
    expect(residuals[4]).toBeLessThan(40);
  });
  it('warns about nearly collinear points and stays usable', () => {
    const line = [{ x: 0, y: 0 }, { x: 200, y: 4 }, { x: 400, y: 0 }];
    const c = ok(line.map((m) => point(m, f(m))));
    expect(c.warnings).toContain('collinear');
    expect(c.kind).toBe('similarity');
    expectVec(c.toPixel(fromLocal(ORIGIN, { x: 0, y: 300 })), f({ x: 0, y: 300 }));
  });
  it('warns about mixed-up and implausible points', () => {
    const [a, b, d] = corners;
    expect(ok([point(a, f(a)), point(b, f(d)), point(d, f(b))]).warnings).toContain('mirrored');
    expect(ok([point(a, f(a)), point(b, f(b)), point(d, f({ x: 0, y: 900 }))]).warnings).toContain('distorted');
  });
  it('warns if points are close together relative to GPS accuracy', () => {
    const pts = corners.slice(0, 2).map((m) => point(m, f(m), { source: 'gps', accuracy: 100 }));
    expect(ok(pts).warnings).toContain('close-together');
  });
  it('scales the accuracy circle', () => {
    const c = ok(corners.map((m) => point(m, f(m))));
    const center = c.toPixel(ORIGIN);
    for (const p of c.circleToPixels(ORIGIN, 10)) expect(Math.hypot(p.x - center.x, p.y - center.y)).toBeCloseTo(15, 3);
  });
  it('measures the distance off the map', () => {
    const up = photo(0, 2, { x: 0, y: 1000 });
    const c = ok(corners.map((m) => point(m, up(m))));
    expect(distanceOffMap(c, fromLocal(ORIGIN, { x: 100, y: 100 }), 1000, 1000)).toBe(0);
    expect(distanceOffMap(c, fromLocal(ORIGIN, { x: 700, y: 100 }), 1000, 1000)).toBeCloseTo(200, 1);
  });
});
