import test from 'node:test'; import assert from 'node:assert/strict';
import * as M from '../src/model.ts'; import * as G from '../src/gates.ts'; import { evaluate, chain } from '../src/evaluate.ts'; import { solve } from '../src/solver-node.ts'; import { parseOutput, NecError } from '../src/nec-output.ts'; import { GROUNDS, LINES } from '../src/data.ts'; import { feedline, swr, matchedLoss } from '../src/line.ts'; import { C, FT, awgRadius } from '../src/units.ts';
const near = (a: number, b: number, tol: number, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b}`);
const total = (m: M.Model, roles = ['driven']) => m.wires.filter(w => roles.includes(w.role)).reduce((s, w) => s + M.segLen(w) * w.segs, 0);
const G1 = GROUNDS.average;
test('units', () => { near(awgRadius(14) * 2000, 1.628, 0.001); near(C / 299.792458, 1, 1e-12); near(FT * 100, 30.48, 1e-9); });
test('geometry keeps the requested wire length, height and angle', () => {
  for (const angle of [60, 90, 120, 180]) for (const azimuth of [0, 33, 270]) {
    const m = M.invertedV({ f: 7.1, length: 20, apex: 12, angle, azimuth });
    near(total(m), 20, 1e-9); near(M.maxHeight(m), 12, 1e-9);
    near(M.minHeight(m), 12 - (10 - M.segLen(m.wires[0]) / 2) * Math.cos(angle * Math.PI / 360), 1e-9);
    for (const w of m.wires) near(M.segLen(w), M.segLen(m.wires[0]), 1e-9, 'feed segment equals its neighbours');
  }
  const d = M.dipole({ f: 14.1, length: 10, height: 8, slope: 30 }); near(total(d), 10, 1e-9); near(M.maxHeight(d) - M.minHeight(d), 5, 1e-9); assert.equal(d.wires[0].segs % 2, 1);
  const v = M.elevatedVertical({ f: 7.1, height: 10, radial: 10, base: 3, radials: 4 }); near(M.maxHeight(v), 13, 1e-9); near(total(v, ['radial']), 40, 1e-9);
});
test('off-centre feed: leg lengths follow the split and the total is kept', () => {
  const leg = (az: number): M.Leg => ({ az, droop: 20, bendAt: null, bend: null }), m = M.bentDipole({ f: 7.1, length: 20.6, split: 0.2, apex: 12, legs: [leg(0), leg(140)] });
  near(total(m), 20.6, 1e-9); const s = M.segLen(m.wires[0]) / 2; near(M.segLen(m.wires[1]) * m.wires[1].segs + s, 0.2 * 20.6, 1e-9); near(M.segLen(m.wires[2]) * m.wires[2].segs + s, 0.8 * 20.6, 1e-9);
});
test('an ideal balun divides impedance and loses nothing', () => { const r = chain({ r: 200, x: 40 }, 14, [{ ratio: 4 }]); assert.deepEqual(r, { lossDb: 0, zIn: { r: 50, x: 10 }, parts: [], volts: [] }); });
test('feedline loss equals the heat added up piece by piece, at any mismatch', () => {
  let seed = 5; const U = (a: number, b: number) => a + (b - a) * ((seed = (seed * 48271) % 2147483647) / 2147483647), all = Object.values(LINES).filter(l => !l.id.endsWith('wet'));
  for (let t = 0; t < 60; t++) {
    const l = all[Math.floor(U(0, all.length))], z = { r: 10 ** U(0.7, 3.8), x: U(-2500, 2500) }, f = U(3.5, 29), feet = U(3, 150), N = 3000, dx = (feet * FT) / N, u = Math.LN10 / 20 / 100 / FT, w = 2e6 * Math.PI * f, v = 299792458 * l.vf, R = 2 * l.k1 * Math.sqrt(f) * u * l.z0, G = (2 * l.k2 * f * u) / l.z0, X = (w * l.z0) / v, B = w / (l.z0 * v);
    let ir = 1, ix = 0, vr = z.r, vx = z.x, heat = 0, top = Math.hypot(vr, vx);
    for (let n = 0; n < N; n++) { const h = dx / 2, mr = vr + (ir * R - ix * X) * h, mx = vx + (ir * X + ix * R) * h, jr = ir + (vr * G - vx * B) * h, jx = ix + (vr * B + vx * G) * h; heat += ((jr * jr + jx * jx) * R + (mr * mr + mx * mx) * G) * dx; vr += (jr * R - jx * X) * dx; vx += (jr * X + jx * R) * dx; ir += (mr * G - mx * B) * dx; ix += (mr * B + mx * G) * dx; top = Math.max(top, Math.hypot(vr, vx)); }
    near(feedline(z, l, f, feet).lossDb, 10 * Math.log10((z.r + heat) / z.r), 0.001, l.id);
    near(feedline(z, l, f, feet).volts1W, top / Math.sqrt(z.r + heat), 0.002 * top / Math.sqrt(z.r + heat), l.id);
  }
});
test('feedline: loss can be below the matched figure on a short line, as AC6LA shows for an 80 m dipole on RG-8X', () => {
  const over = (feet: number) => feedline({ r: 54.52, x: 62.84 }, LINES.rg8x, 3.5, feet).lossDb - matchedLoss(LINES.rg8x, 3.5, feet); assert.ok(over(45) < 0); assert.ok(over(65) > 0);
});
test('feedline: exact cases', () => {
  const ideal = { ...LINES.w551, k1: 0, k2: 0 }, f = 14.1, q = (C * ideal.vf) / f / 4 / FT;
  let r = feedline({ r: 100, x: 0 }, ideal, f, q); near(r.zIn.r, 405 ** 2 / 100, 1e-6); near(r.lossDb, 0, 1e-9);
  r = feedline({ r: 100, x: 50 }, ideal, f, 2 * q); near(r.zIn.r, 100, 1e-6); near(r.zIn.x, 50, 1e-6);
  r = feedline({ r: 50, x: 0 }, LINES.rg213, 14.1, 100); near(r.lossDb, matchedLoss(LINES.rg213, 14.1, 100), 0.01); near(r.zIn.r, 50, 0.5);
  // Loss shared equally between metal and insulation is the one case where the textbook mismatch formula is exact.
  const f2 = 28, k = LINES.rg58.k1 * Math.sqrt(f2) / 2, even = { ...LINES.rg58, k1: k / Math.sqrt(f2), k2: k / f2 }, long = feedline({ r: 250, x: 0 }, even, f2, 400), g = (250 - 50) / 300, a = 10 ** (long.matchedLossDb / 10);
  near(long.lossDb, 10 * Math.log10((a * a - g * g) / (a * (1 - g * g))), 1e-6, 'closed-form mismatch loss');
  near(swr({ r: 25, x: 0 }), 2, 1e-12); assert.throws(() => feedline({ r: -1, x: 0 }, LINES.rg58, 7, 10));
  const s = chain({ r: 300, x: -1100 }, 14.1, [{ line: LINES.w551, feet: 50 }, { line: LINES.rg8x, feet: 10 }]); assert.ok(s.lossDb > 0 && s.zIn.r > 0);
});
test('average gain test rejects the short-feed model that every engine accepts', async () => {
  const m = M.invertedV({ f: 14.1, length: 84 * FT, apex: 40 * FT, angle: 120, density: 20 }), s = 0.05, leg = (84 * FT - 2 * s) / 2, sn = Math.sin(Math.PI / 3), cs = 0.5, z = 40 * FT;
  m.wires[0].a = [0, -s, z]; m.wires[0].b = [0, s, z]; m.wires[1] = { ...m.wires[1], a: [0, s, z], b: [0, s + leg * sn, z - leg * cs] }; m.wires[2] = { ...m.wires[2], a: [0, -s, z], b: [0, -s - leg * sn, z - leg * cs] };
  const r = await solve(M.deck(m, { ground: null, freqs: { start: 14.1 }, pattern: 'average', lossless: true })); assert.equal(G.averageGain(r).ok, false);
});
test('unsuitable models are refused before simulation', async () => {
  let calls = 0; const spy = async (d: string) => { calls++; return solve(d); };
  const low = await evaluate(density => M.dipole({ f: 7.1, density, length: 20, height: 0.8 }), 7.1, G1, [], spy); assert.equal(low.status, 'fail'); assert.equal(low.z, undefined); assert.equal(calls, 0);
  const sea = await evaluate(density => M.dipole({ f: 7.1, density, length: 20, height: 1 }), 7.1, GROUNDS.sea, [], spy); assert.equal(sea.status, 'fail');
  const buried = await evaluate(density => M.elevatedVertical({ f: 7.1, density, height: 10, radial: 10, base: 0 }), 7.1, G1, [], spy); assert.equal(buried.status, 'fail');
});
test('solver failures surface as failures, never as numbers', async () => {
  const make = (density: number) => M.dipole({ f: 7.1, density, length: 20, height: 10 });
  for (const bad of [async () => { throw new Error('timeout'); }, async () => parseOutput('')]) { const r = await evaluate(make, 7.1, G1, [], bad as any); assert.equal(r.status, 'fail'); assert.equal(r.net, undefined); }
  assert.throws(() => parseOutput('ANTENNA'), NecError);
  await assert.rejects(solve('CE\nGW 1 5 0 0 0 0 0 0 .001\nGE 0\nEN\n')); await assert.rejects(solve('garbage'));
  assert.ok((await solve(M.deck(make(40), { ground: G1, freqs: { start: 7.1 } }))).points[0].z.r > 0, 'solver still works after failures');
});
test('a good model returns finite system numbers', async () => {
  const r = await evaluate(density => M.invertedV({ f: 14.1, density, length: 10.2, apex: 12, angle: 120 }), 14.1, G1, [{ line: LINES.rg8x, feet: 60 }], solve);
  assert.equal(r.status, 'pass'); for (const v of [r.peak, r.average, r.best, r.lossDb, r.net]) assert.ok(Number.isFinite(v)); assert.ok(r.best! >= r.average!);
});
test('a browser whose sines and roots differ in the last digit builds the same antennas', async () => {
  // Safari and Chrome do differ there. Before 0.8.1 it changed how one delta loop was divided, and its impedance by 0.4%.
  const { cases } = await import('../scripts/cases.ts'), { generate, layout } = await import('../src/candidates.ts'), { SCENARIOS } = await import('../src/scenarios.ts'), M = await import('../src/model.ts');
  const f = new Float64Array(1), u = new BigInt64Array(f.buffer), names = ['sin', 'cos', 'tan', 'atan2', 'asin', 'acos', 'hypot'] as const, real = Object.fromEntries(names.map(n => [n, Math[n]])) as Record<string, (...a: number[]) => number>;
  const skewed = <T>(seed: number, job: () => T): T => { let s = seed; for (const n of names) (Math as unknown as Record<string, unknown>)[n] = (...a: number[]) => { const v = real[n](...a); if (!v || !Number.isFinite(v)) return v; s = (s * 48271) % 2147483647; f[0] = v; u[0] += BigInt((s % 3) - 1); return f[0]; }; try { return job(); } finally { Object.assign(Math, real); } };
  const segs = () => cases().flatMap(c => [M.NORMAL, M.FINE].map(d => `${c.id} ${c.make(d).wires.map(w => w.segs).join()}`)), fit = () => SCENARIOS.map(s => generate(structuredClone(s.input))).map(g => [g.candidates.map(c => `${c.name} ${c.lineFt} ${c.buy} ${layout(c).map(w => [w.a.x, w.a.y, w.a.z, w.b.x, w.b.y, w.b.z].map(v => Math.round(v * 20)).join()).length}`), g.rejected, g.moves]);
  const a = segs(), b = fit(); for (let t = 1; t <= 12; t++) { const x = skewed(t * 7919, segs); x.forEach((v, k) => assert.equal(v, a[k])); assert.deepEqual(skewed(t * 104729, fit), b); }
});
